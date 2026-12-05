// Création d'un adhérent par un coach : compte de connexion + profil + fiche.
// Seul un coach ou un admin peut l'appeler (vérifié ci-dessous avec son jeton).
// Aucun e-mail n'est envoyé dans le POC : le compte est créé avec un mot de passe aléatoire.
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reponse = (corps: unknown, statut = 200) =>
  new Response(JSON.stringify(corps), { status: statut, headers: { ...CORS, "Content-Type": "application/json" } });

function cleService(): string {
  const v = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (v) return v;
  const liste = Deno.env.get("SUPABASE_SECRET_KEYS"); // nouvelles clés (format JSON)
  if (liste) return Object.values(JSON.parse(liste))[0] as string;
  throw new Error("Clé de service introuvable");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const admin = createClient(url, cleService(), { auth: { persistSession: false } });

    // 1. Qui appelle ? (jeton de l'utilisateur connecté)
    const jeton = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    const { data: u, error: eu } = await admin.auth.getUser(jeton);
    if (eu || !u.user) return reponse({ erreur: "Non connecté" }, 401);
    const { data: moi } = await admin.from("profiles").select("role").eq("id", u.user.id).single();
    if (!moi || !["coach", "admin"].includes(moi.role)) return reponse({ erreur: "Réservé aux coachs" }, 403);

    // 2. Données saisies
    const d = await req.json();
    if (!d.prenom || !d.nom) return reponse({ erreur: "Prénom et nom obligatoires" }, 400);
    if (!["performance", "bien_etre"].includes(d.public_cible)) return reponse({ erreur: "Public invalide" }, 400);
    const email = (d.email || `${crypto.randomUUID()}@sans-email.example.com`).trim().toLowerCase();

    // 3. Compte de connexion (le profil est créé par le déclencheur de la base, rôle « adherent »)
    const { data: cree, error: ec } = await admin.auth.admin.createUser({
      email,
      password: crypto.randomUUID() + "Aa1!",
      email_confirm: true,
      user_metadata: { prenom: d.prenom, nom: d.nom },
    });
    if (ec) return reponse({ erreur: ec.message.includes("already") ? "Cet e-mail a déjà un compte" : ec.message }, 400);
    const uid = cree.user.id;

    const coach = d.coach_id || u.user.id;
    await admin.from("profiles").update({
      telephone: d.telephone || null,
      date_naissance: d.date_naissance || null,
      sexe: d.sexe || null,
      coach_id: coach,
    }).eq("id", uid);

    // Première étape de la méthode (ordre le plus petit)
    const { data: etape } = await admin.from("methode_etapes").select("id").order("ordre").limit(1).maybeSingle();
    const { data: reglage } = await admin.from("reglages").select("valeur").eq("cle", "periodicite_bilan_debutant_j").maybeSingle();

    const { data: adh, error: ea } = await admin.from("adherents").insert({
      profile_id: uid,
      coach_id: coach,
      public_cible: d.public_cible,
      objectif_principal: d.objectif_principal || null,
      frequence_cible: Number(d.frequence_cible) || 2,
      periodicite_bilan_j: Number(reglage?.valeur ?? 30),
      etape_id: etape?.id ?? null,
      inbody_id: d.inbody_id || null,
    }).select("id").single();
    if (ea) {
      await admin.auth.admin.deleteUser(uid); // pas de compte orphelin
      return reponse({ erreur: ea.message.includes("inbody_id") ? "Cet identifiant InBody est déjà utilisé" : ea.message }, 400);
    }
    return reponse({ adherent_id: adh.id });
  } catch (e) {
    return reponse({ erreur: e instanceof Error ? e.message : String(e) }, 500);
  }
});
