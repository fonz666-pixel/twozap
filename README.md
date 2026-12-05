# Twozap : POC de l'application

Application de suivi des adhérents de Twozap (coaching sportif, Bordeaux).
POC démontrable sur téléphone, **données 100 % fictives**. Brief : v3 du 5 décembre 2026.

## Pile technique
- **Expo (SDK 58) + Expo Router**, TypeScript : un seul code pour le web (démo), iPhone et Android.
- **Supabase** : projet `twozap` (`bcjexzmngpsmzkqynega`, Paris). Auth, Postgres, sécurité ligne par ligne (RLS).
- **Netlify** : build web (`netlify.toml`), sur un compte dédié à Twozap.

## Arborescence
```
src/
  app/                    écrans (Expo Router : un fichier = un écran)
    connexion.tsx         connexion + comptes de démo
    (adherent)/           onglets adhérent : accueil, parcours, progression, séances, boutique
    coach/(onglets)/      onglets coach : adhérents, planning, publications, réglages
    coach/adherent/[id]   fiche adhérent
  metier/                 règles métier commentées (carnet, forme, alertes, promos)
  lib/                    connexion Supabase, session, requêtes, mise en forme
  components/             composants d'interface
  theme.ts                charte graphique (un seul fichier à changer)
  config.ts               adresse Supabase, comptes de démo
supabase/
  migrations/             schéma (toutes les tables du POC) et sécurité
  seed.sql                données de démo (efface tout et recrée)
exemples/
  inbody_lb120_exemple.csv  export Lookin'Body 120 fictif (aussi proposé dans l'écran d'import)
docs/charte/                photo de la fresque de la salle (référence des couleurs)
```

## Comptes de démonstration
Mot de passe commun : `Twozap-demo-2026` (boutons directs sur l'écran de connexion).
- Coachs : `patrice.demo@example.com`, `christophe.demo@example.com`
- Adhérents : `sophie`, `julie`, `camille`, `michel` (bien-être), `thomas`, `nicolas`, `yanis` (performance), `antoine` (carnet presque vide), tous en `<prenom>.demo@example.com`.

**À retirer avant toute donnée réelle** (`DEMO.actif = false` dans `src/config.ts` et suppression des comptes).

## Commandes
```bash
npm install
npx expo start            # développement (touche w pour le web)
npm run typecheck
npm run build:web         # version web dans dist/
```
Hors ligne vis-à-vis des services Expo : préfixer par `EXPO_OFFLINE=1`.

## Règles importantes
- Tout paramètre métier est en base (`reglages`, `methode_etapes`, `activities`, `packages`, `inbody_column_map`) : jamais en dur dans les écrans.
- Les choix provisoires du brief sont marqués **[HYPOTHÈSE]** dans le code et `hypothese = true` dans `reglages`.
- Le rôle d'un compte n'est jamais lu depuis le client : tout nouveau compte est « adherent », un coach est désigné en base.
- Données de santé (`health_screening`, `measurements`, `fitness_tests`, `hr_zones`, `device_data`) séparées de l'identité (`profiles`).

## Avancement
| Lot | Contenu | État |
|---|---|---|
| 1 | Socle : Expo, Supabase, auth, rôles, thème, navigation, seed, build web | fait (à valider) |
| 2 | Suivi + import InBody : création d'adhérent, saisie de bilan (mesures, tests, VO2 max et zones FC), courbes, comparaison bilan par bilan, import CSV Lookin'Body 120 avec rapprochement et doublons | fait (à valider) |
| 3 | Séances et carnets | à faire |
| 4 | Forme du jour | à faire |
| 5 | Contenus et promos | à faire |
| 6 | Boutique (Stripe test) | à faire |
| 7 | Finition démo | à faire |
