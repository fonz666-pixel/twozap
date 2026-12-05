// Envoi des e-mails en file (table emails) par Brevo.
// Appelée chaque minute par la base (pg_cron + pg_net) avec la clé gardée dans le coffre de la base (vault),
// ou par un coach connecté (bouton « Envoyer maintenant » des réglages).
// Sans BREVO_API_KEY ou sans expéditeur validé, les e-mails restent « en attente ».
import { createClient } from "npm:@supabase/supabase-js@2";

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

    // Appel autorisé : la tâche planifiée (clé partagée) ou un coach connecté.
    const cle = req.headers.get("x-twozap-cle");
    let autorise = false;
    if (cle) {
      const { data } = await admin.rpc("courriel_cle_ok", { p_cle: cle });
      autorise = data === true;
    }
    if (!autorise) {
      const jeton = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
      const { data: u } = await admin.auth.getUser(jeton);
      if (u?.user) {
        const { data: p } = await admin.from("profiles").select("role").eq("id", u.user.id).single();
        autorise = !!p && ["coach", "admin"].includes(p.role);
      }
    }
    if (!autorise) return reponse({ erreur: "Non autorisé" }, 401);

    const brevo = Deno.env.get("BREVO_API_KEY");
    const { data: reglage } = await admin.from("reglages").select("valeur").eq("cle", "email_expediteur").maybeSingle();
    const exp = (reglage?.valeur ?? {}) as { nom?: string; email?: string };
    if (!brevo || !exp.email) return reponse({ envoyes: 0, attente: "Clé Brevo ou expéditeur manquant" });

    const { data: file } = await admin.from("emails").select("*").eq("statut", "en_attente").lt("essais", 5)
      .order("cree_le").limit(40);
    let envoyes = 0;
    for (const e of file ?? []) {
      const r = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": brevo, "Content-Type": "application/json", accept: "application/json" },
        body: JSON.stringify({
          sender: { name: exp.nom || "Twozap", email: exp.email },
          to: [{ email: e.destinataire, name: e.nom || undefined }],
          subject: e.sujet,
          htmlContent: e.corps,
        }),
      });
      if (r.ok) {
        envoyes++;
        await admin.from("emails").update({ statut: "envoye", envoye_le: new Date().toISOString(), erreur: null, essais: e.essais + 1 }).eq("id", e.id);
      } else {
        const t = (await r.text()).slice(0, 300);
        await admin.from("emails").update({ statut: e.essais + 1 >= 5 ? "erreur" : "en_attente", erreur: `Brevo ${r.status} : ${t}`, essais: e.essais + 1 }).eq("id", e.id);
      }
    }
    return reponse({ envoyes });
  } catch (e) {
    return reponse({ erreur: e instanceof Error ? e.message : String(e) }, 500);
  }
});
