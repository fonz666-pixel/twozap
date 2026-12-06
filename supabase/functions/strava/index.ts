// Strava : relais des activités de la montre (Garmin Connect → Strava → Twozap).
// Déployée sans vérification JWT (Strava appelle le retour de connexion et le webhook sans jeton) :
// chaque action vérifie elle-même l'appelant.
//
//  POST {action:"lien"}         adhérent connecté → adresse d'autorisation Strava
//  GET  ?code=…&state=…         retour de Strava après accord → jetons, première synchro, retour dans l'appli
//  POST {action:"synchro"}      adhérent connecté → relit ses 7 derniers jours
//  POST {action:"deconnecter"}  adhérent connecté → révoque l'accès chez Strava et efface tout
//  GET  ?hub.mode=subscribe…    validation du webhook Strava
//  POST {object_type,…}         événement Strava (activité créée/modifiée/supprimée, accès retiré)
//
// Secrets : STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET, APP_URL (facultatif). Le jeton de vérification du webhook est tiré du secret.
// Règles Strava (juin 2026) : 7 jours de données au plus, activités privées jamais lues (portée activity:read),
// partage aux coachs seulement avec l'accord de l'adhérent (géré par la base).
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (corps: unknown, statut = 200) =>
  new Response(JSON.stringify(corps), { status: statut, headers: { ...CORS, "Content-Type": "application/json" } });

const CLIENT_ID = Deno.env.get("STRAVA_CLIENT_ID") ?? "";
const CLIENT_SECRET = Deno.env.get("STRAVA_CLIENT_SECRET") ?? "";
const APP = (Deno.env.get("APP_URL") ?? "https://twozap-demo.netlify.app").replace(/\/$/, "");
const RETOUR = `${Deno.env.get("SUPABASE_URL")}/functions/v1/strava`;
const JOURS = 7;

function cleService(): string {
  const v = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (v) return v;
  const liste = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (liste) return Object.values(JSON.parse(liste))[0] as string;
  throw new Error("Clé de service introuvable");
}

// --- « state » signé : l'adhérent qui a demandé la connexion, valable 30 min. ---
async function hmac(texte: string): Promise<string> {
  const cle = await crypto.subtle.importKey("raw", new TextEncoder().encode(CLIENT_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", cle, new TextEncoder().encode(texte));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const signer = async (adh: string) => { const t = `${adh}.${Date.now()}`; return `${t}.${await hmac(t)}`; };
async function lireState(state: string): Promise<string | null> {
  const [adh, ts, sig] = state.split(".");
  if (!adh || !ts || !sig || Date.now() - Number(ts) > 30 * 60 * 1000) return null;
  return (await hmac(`${adh}.${ts}`)) === sig ? adh : null;
}

async function adherentAppelant(admin: SupabaseClient, req: Request): Promise<string | null> {
  const jeton = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  const { data: u } = await admin.auth.getUser(jeton);
  if (!u?.user) return null;
  const { data: a } = await admin.from("adherents").select("id").eq("profile_id", u.user.id).maybeSingle();
  return a?.id ?? null;
}

async function jetonValide(admin: SupabaseClient, adh: string): Promise<string | null> {
  const { data: j } = await admin.from("strava_jetons").select("*").eq("adherent_id", adh).maybeSingle();
  if (!j) return null;
  if (new Date(j.expire_le).getTime() - Date.now() > 120_000) return j.access_token;
  const r = await fetch("https://www.strava.com/oauth/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, grant_type: "refresh_token", refresh_token: j.refresh_token }),
  });
  if (!r.ok) throw new Error(`Strava a refusé le renouvellement (${r.status})`);
  const t = await r.json();
  await admin.from("strava_jetons").update({
    access_token: t.access_token, refresh_token: t.refresh_token, expire_le: new Date(t.expires_at * 1000).toISOString(),
  }).eq("adherent_id", adh);
  return t.access_token;
}

/** Relit les 7 derniers jours : ajoute, met à jour, retire ce qui a disparu de Strava, purge le reste. */
async function synchroniser(admin: SupabaseClient, adh: string): Promise<number> {
  const jeton = await jetonValide(admin, adh);
  if (!jeton) throw new Error("Strava n'est pas connecté");
  const apres = Math.floor(Date.now() / 1000) - JOURS * 86400;
  const r = await fetch(`https://www.strava.com/api/v3/athlete/activities?after=${apres}&per_page=100`, { headers: { Authorization: `Bearer ${jeton}` } });
  if (r.status === 401) throw new Error("Accès Strava retiré : reconnectez Strava");
  if (!r.ok) throw new Error(`Strava indisponible (${r.status})`);
  const liste = ((await r.json()) as any[]).filter((a) => !a.private && a.visibility !== "only_me");
  const lignes = liste.map((a) => ({
    id: a.id, adherent_id: adh, nom: a.name ?? null, sport: a.sport_type ?? a.type ?? null, debut: a.start_date,
    duree_s: a.moving_time ?? a.elapsed_time ?? null, distance_m: a.distance ?? null, denivele_m: a.total_elevation_gain ?? null,
    fc_moy: a.has_heartrate ? a.average_heartrate : null, fc_max: a.has_heartrate ? a.max_heartrate : null, recue_le: new Date().toISOString(),
  }));
  if (lignes.length) {
    const { error } = await admin.from("strava_activites").upsert(lignes);
    if (error) throw new Error(error.message);
  }
  // Ce que Strava ne renvoie plus (supprimé ou devenu privé) et tout ce qui a plus de 7 jours.
  const garder = lignes.map((l) => l.id);
  let q = admin.from("strava_activites").delete().eq("adherent_id", adh);
  if (garder.length) q = q.not("id", "in", `(${garder.join(",")})`);
  await q;
  await admin.from("strava_connexions").update({ derniere_synchro: new Date().toISOString() }).eq("adherent_id", adh);
  return lignes.length;
}

async function effacer(admin: SupabaseClient, adh: string) {
  await admin.from("strava_activites").delete().eq("adherent_id", adh);
  await admin.from("strava_connexions").delete().eq("adherent_id", adh);
  await admin.from("strava_jetons").delete().eq("adherent_id", adh);
}

const pageRetour = (ok: boolean, message: string) =>
  Response.redirect(`${APP}/progression?strava=${ok ? "ok" : "erreur"}&message=${encodeURIComponent(message)}`, 302);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!CLIENT_ID || !CLIENT_SECRET) return json({ erreur: "Strava n'est pas encore configuré (identifiants de l'application manquants)" }, 503);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, cleService(), { auth: { persistSession: false } });
  const url = new URL(req.url);

  try {
    // --- Appels de Strava (GET) ---
    if (req.method === "GET") {
      if (url.searchParams.get("hub.mode") === "subscribe") {
        if (url.searchParams.get("hub.verify_token") !== (await hmac("webhook-twozap"))) return json({ erreur: "jeton de vérification" }, 403);
        return json({ "hub.challenge": url.searchParams.get("hub.challenge") });
      }
      if (url.searchParams.get("error")) return pageRetour(false, "Connexion Strava annulée");
      const adh = await lireState(url.searchParams.get("state") ?? "");
      const code = url.searchParams.get("code");
      if (!adh || !code) return pageRetour(false, "Lien expiré : recommencez depuis l'appli");
      const portee = url.searchParams.get("scope") ?? "";
      if (!portee.includes("activity:read")) return pageRetour(false, "Cochez l'accès aux activités pour que Twozap les voie");
      const r = await fetch("https://www.strava.com/oauth/token", {
        method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, code, grant_type: "authorization_code" }),
      });
      if (!r.ok) return pageRetour(false, `Strava a refusé la connexion (${r.status})`);
      const t = await r.json();
      // Un compte Strava ne peut être relié qu'à un adhérent : on libère l'ancien lien s'il existe.
      const { data: ancien } = await admin.from("strava_jetons").select("adherent_id").eq("athlete_id", t.athlete.id).maybeSingle();
      if (ancien && ancien.adherent_id !== adh) await effacer(admin, ancien.adherent_id);
      const { error: ej } = await admin.from("strava_jetons").upsert({
        adherent_id: adh, athlete_id: t.athlete.id, access_token: t.access_token, refresh_token: t.refresh_token,
        expire_le: new Date(t.expires_at * 1000).toISOString(),
      });
      if (ej) return pageRetour(false, ej.message);
      await admin.from("strava_connexions").upsert({ adherent_id: adh, prenom_strava: t.athlete.firstname ?? null }, { onConflict: "adherent_id", ignoreDuplicates: false });
      let n = 0;
      try { n = await synchroniser(admin, adh); } catch (_) { /* la connexion est faite ; la synchro réessaiera */ }
      return pageRetour(true, `Strava connecté : ${n} activité${n > 1 ? "s" : ""} sur 7 jours`);
    }

    const corps = await req.json().catch(() => ({}));

    // --- Événement du webhook Strava ---
    if (corps.object_type && corps.owner_id) {
      const { data: j } = await admin.from("strava_jetons").select("adherent_id").eq("athlete_id", corps.owner_id).maybeSingle();
      if (!j) return json({ ok: true });
      // Les événements Strava ne sont pas signés : on ne croit pas le message, on relit Strava.
      // La relecture retire les activités supprimées ; un accès vraiment retiré répond 401 et tout est effacé.
      try { await synchroniser(admin, j.adherent_id); } catch (e) {
        if (String(e).includes("Accès Strava retiré") || String(e).includes("renouvellement (4")) await effacer(admin, j.adherent_id);
      }
      return json({ ok: true });
    }

    // --- Coach : abonnement au webhook Strava (une fois, après l'enregistrement des identifiants) ---
    if (corps.action === "webhook") {
      const jeton = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
      const { data: u } = await admin.auth.getUser(jeton);
      const { data: moi } = u?.user ? await admin.from("profiles").select("role").eq("id", u.user.id).single() : { data: null };
      if (!moi || !["coach", "admin"].includes(moi.role)) return json({ erreur: "Réservé aux coachs" }, 403);
      const base = `https://www.strava.com/api/v3/push_subscriptions?client_id=${CLIENT_ID}&client_secret=${CLIENT_SECRET}`;
      const existants = await (await fetch(base)).json().catch(() => []);
      if (Array.isArray(existants) && existants.length) return json({ ok: true, deja: true, abonnement: existants[0].id });
      const r = await fetch("https://www.strava.com/api/v3/push_subscriptions", {
        method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, callback_url: RETOUR, verify_token: await hmac("webhook-twozap") }),
      });
      const t = await r.json().catch(() => ({}));
      return r.ok ? json({ ok: true, abonnement: t.id }) : json({ erreur: `Strava : ${JSON.stringify(t)}` }, 502);
    }

    // --- Actions de l'appli ---
    const adh = await adherentAppelant(admin, req);
    if (!adh) return json({ erreur: "Réservé aux adhérents connectés" }, 401);
    if (corps.action === "lien") {
      const p = new URLSearchParams({ client_id: CLIENT_ID, redirect_uri: RETOUR, response_type: "code", approval_prompt: "auto",
        scope: "read,activity:read", state: await signer(adh) });
      return json({ url: `https://www.strava.com/oauth/authorize?${p}` });
    }
    if (corps.action === "synchro") return json({ ok: true, activites: await synchroniser(admin, adh) });
    if (corps.action === "deconnecter") {
      const jeton = await jetonValide(admin, adh).catch(() => null);
      if (jeton) await fetch("https://www.strava.com/oauth/deauthorize", { method: "POST", headers: { Authorization: `Bearer ${jeton}` } }).catch(() => {});
      await effacer(admin, adh);
      return json({ ok: true });
    }
    return json({ erreur: "Action inconnue" }, 400);
  } catch (e) {
    return json({ erreur: e instanceof Error ? e.message : String(e) }, 500);
  }
});
