// Envoi des notifications en file (table notifications) sur les téléphones abonnés (Web Push).
// Appelée chaque minute par la base (pg_cron + pg_net) avec la clé gardée dans le coffre (vault),
// ou par un utilisateur connecté (bouton « Tester » : il ne peut alors envoyer qu'à lui-même).
// Au premier appel, génère les clés VAPID : la privée va dans le coffre, la publique dans les réglages.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-twozap-cle",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reponse = (corps: unknown, statut = 200) =>
  new Response(JSON.stringify(corps), { status: statut, headers: { ...CORS, "Content-Type": "application/json" } });

function cleService(): string {
  const v = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (v) return v;
  const liste = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (liste) return Object.values(JSON.parse(liste))[0] as string;
  throw new Error("Clé de service introuvable");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, cleService(), { auth: { persistSession: false } });

    // Clés VAPID (générées une seule fois).
    let { data: privee } = await admin.rpc("push_cle_privee");
    if (!privee) {
      const k = webpush.generateVAPIDKeys();
      await admin.rpc("push_enregistrer_cles", { p_publique: k.publicKey, p_privee: k.privateKey });
      ({ data: privee } = await admin.rpc("push_cle_privee"));
    }
    const { data: publique } = await admin.rpc("push_cle_publique");
    webpush.setVapidDetails("mailto:twozap2@gmail.com", publique as string, privee as string);

    // Appel autorisé : la tâche planifiée (clé partagée), ou un utilisateur connecté pour un test sur ses appareils.
    const cle = req.headers.get("x-twozap-cle");
    let tache = false;
    if (cle) {
      const { data } = await admin.rpc("courriel_cle_ok", { p_cle: cle });
      tache = data === true;
    }
    let seulement: string | null = null;
    if (!tache) {
      const jeton = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
      const { data: u } = await admin.auth.getUser(jeton);
      if (!u?.user) return reponse({ erreur: "Non autorisé" }, 401);
      seulement = u.user.id;
      const corps = await req.json().catch(() => ({}));
      if (corps?.test) {
        await admin.from("notifications").insert({ profile_id: seulement, type: "test", titre: "Twozap", corps: "Les notifications sont activées sur cet appareil.", lien: "/" });
      }
    }

    let q = admin.from("notifications").select("*").eq("statut", "en_attente").order("cree_le").limit(100);
    if (seulement) q = q.eq("profile_id", seulement);
    const { data: file } = await q;
    let envoyes = 0;
    for (const n of file ?? []) {
      const { data: appareils } = await admin.from("push_abonnements").select("*").eq("profile_id", n.profile_id);
      if (!appareils?.length) {
        await admin.from("notifications").update({ statut: "sans_appareil" }).eq("id", n.id);
        continue;
      }
      const charge = JSON.stringify({ titre: n.titre, corps: n.corps, lien: n.lien, id: n.id });
      let ok = 0; const erreurs: string[] = [];
      for (const a of appareils) {
        try {
          await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, charge, { TTL: 86400, urgency: "normal" });
          ok++;
        } catch (e: any) {
          // Abonnement expiré ou retiré par l'utilisateur : on l'oublie.
          if (e?.statusCode === 404 || e?.statusCode === 410) await admin.from("push_abonnements").delete().eq("id", a.id);
          else erreurs.push(`${e?.statusCode ?? ""} ${e?.body ?? e?.message ?? e}`.slice(0, 200));
        }
      }
      envoyes += ok;
      await admin.from("notifications").update(ok
        ? { statut: "envoye", envoye_le: new Date().toISOString(), erreur: erreurs.join(" | ") || null }
        : { statut: erreurs.length ? "erreur" : "sans_appareil", erreur: erreurs.join(" | ") || null }).eq("id", n.id);
    }
    return reponse({ envoyes });
  } catch (e) {
    return reponse({ erreur: e instanceof Error ? e.message : String(e) }, 500);
  }
});
