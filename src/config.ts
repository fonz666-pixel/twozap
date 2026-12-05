/**
 * Configuration de l'application.
 * La clé « publishable » de Supabase est publique par nature : la sécurité
 * vient des règles de la base (RLS), pas du secret de cette clé.
 * Les valeurs peuvent être remplacées par les variables EXPO_PUBLIC_*.
 */
export const SUPABASE_URL =
  process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://bcjexzmngpsmzkqynega.supabase.co';
export const SUPABASE_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_KEY ?? 'sb_publishable_FBFbrLuc3vk5sCO4KAW-1g_c5SUn6Vi';

/** Comptes de démonstration (données 100 % fictives). À retirer avant toute donnée réelle. */
export const DEMO = {
  actif: true,
  motDePasse: 'Twozap-demo-2026',
  comptes: [
    { email: 'patrice.demo@example.com', libelle: 'Coach Patrice' },
    { email: 'christophe.demo@example.com', libelle: 'Coach Christophe' },
    { email: 'sophie.demo@example.com', libelle: 'Sophie (bien-être)' },
    { email: 'yanis.demo@example.com', libelle: 'Yanis (performance)' },
    { email: 'antoine.demo@example.com', libelle: 'Antoine (carnet presque vide)' },
  ],
};

/**
 * Adresse publique de l'appli, utilisée dans les QR codes (activation, accueil).
 * Sur le web, l'adresse de la page en cours ; sinon EXPO_PUBLIC_SITE_URL.
 */
export const adresseSite = (): string =>
  typeof window !== 'undefined' && window.location?.origin
    ? window.location.origin
    : (process.env.EXPO_PUBLIC_SITE_URL ?? 'https://twozap-demo.netlify.app');
