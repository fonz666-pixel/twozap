// Lien d'accès à usage unique pour un adhérent (QR code montré par le coach à la salle).
// L'adhérent scanne le QR code avec son téléphone et arrive connecté : ni mot de passe, ni e-mail envoyé.
// Seul un coach ou un admin peut demander un lien. Le jeton est à usage unique et expire
// au bout de la durée réglée pour les liens de connexion dans Supabase (1 h par défaut).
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
  const liste = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (liste) return Object.values(JSON.parse(liste))[0] as string;
  throw new Error("Clé de service introuvable");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, cleService(), { auth: { persistSession: false } });

    // 1. L'appelant doit être coach ou admin.
    const jeton = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    const { data: u, error: eu } = await admin.auth.getUser(jeton);
    if (eu || !u.user) return reponse({ erreur: "Non connecté" }, 401);
    const { data: moi } = await admin.from("profiles").select("role").eq("id", u.user.id).single();
    if (!moi || !["coach", "admin"].includes(moi.role)) return reponse({ erreur: "Réservé aux coachs" }, 403);

    // 2. Compte de connexion de l'adhérent.
    const { adherent_id } = await req.json();
    const { data: a } = await admin.from("adherents").select("profile_id").eq("id", adherent_id).single();
    if (!a) return reponse({ erreur: "Adhérent introuvable" }, 404);
    const { data: compte, error: ec } = await admin.auth.admin.getUserById(a.profile_id);
    if (ec || !compte.user?.email) return reponse({ erreur: "Compte de connexion introuvable" }, 404);

    // 3. Jeton de connexion à usage unique (aucun e-mail n'est envoyé : on ne garde que le jeton).
    const { data: lien, error: el } = await admin.auth.admin.generateLink({ type: "magiclink", email: compte.user.email });
    if (el || !lien.properties?.hashed_token) return reponse({ erreur: el?.message ?? "Lien impossible" }, 500);

    return reponse({ token_hash: lien.properties.hashed_token });
  } catch (e) {
    return reponse({ erreur: String(e) }, 500);
  }
});
