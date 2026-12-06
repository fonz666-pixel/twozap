// Lit le compte rendu PDF d'un test (VO2, métabolisme, force) et renvoie les mesures reconnues.
// Réservé aux coachs. Le PDF est envoyé tel quel dans le corps de la requête (application/pdf).
import { createClient } from "npm:@supabase/supabase-js@2";
import { getDocument } from "npm:pdfjs-dist@4.10.38/legacy/build/pdf.mjs";
import { lireTest } from "./lecture.ts";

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
    const jeton = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    const { data: u } = await admin.auth.getUser(jeton);
    if (!u?.user) return reponse({ erreur: "Non autorisé" }, 401);
    const { data: p } = await admin.from("profiles").select("role").eq("id", u.user.id).single();
    if (!p || !["coach", "admin"].includes(p.role)) return reponse({ erreur: "Réservé aux coachs" }, 403);

    const octets = new Uint8Array(await req.arrayBuffer());
    if (octets.length < 100 || new TextDecoder().decode(octets.slice(0, 5)) !== "%PDF-") return reponse({ erreur: "Ce fichier n'est pas un PDF." }, 400);
    const doc = await getDocument({ data: octets, verbosity: 0, isEvalSupported: false, useSystemFonts: false }).promise;
    let texte = "";
    for (let i = 1; i <= Math.min(doc.numPages, 6); i++) {
      const contenu = await (await doc.getPage(i)).getTextContent();
      texte += (contenu.items as any[]).map((x) => (x.str ?? "") + (x.hasEOL ? "\n" : " ")).join("") + "\n";
    }
    if (/LookinBody/i.test(texte)) return reponse({ erreur: "C'est un compte rendu InBody : utilisez « Importer InBody »." }, 422);
    return reponse(lireTest(texte));
  } catch (e) {
    return reponse({ erreur: e instanceof Error ? e.message : String(e) }, 500);
  }
});
