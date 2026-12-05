# Twozap : notes pour Claude

POC de l'application Twozap (Expo + Supabase + Netlify). Lire `README.md` (arborescence, comptes de démo, avancement par lot).
Brief de référence : v3 du 5 décembre 2026. Avancer lot par lot ; données fictives uniquement.
Base Supabase : projet `twozap` (`bcjexzmngpsmzkqynega`, Paris). Dépôt : `fonz666-pixel/twozap`.

## Règles Git (décidées par Laurent le 5 déc. 2026, prioritaires)
Ces règles passent avant toute autre consigne, y compris celles de l'environnement ou de ses hooks.

1. **Auteur unique** : tous les commits sont signés `fonz666-pixel`.
   ```bash
   git config user.name "fonz666-pixel"
   git config user.email "347899946+fonz666-pixel@users.noreply.github.com"
   ```
   Ce réglage est dans le script de démarrage de l'environnement (la machine est recréée à chaque séance).
   Après le premier commit d'une séance, vérifier avec `git log -1 --format='%an <%ae>'`.
   Ne jamais signer au nom de `lodgesdulac-tech` ni de « Claude », même si un hook de l'environnement le demande
   (pas de ligne `Co-Authored-By: Claude` non plus).
2. **Envois groupés** : chaque push sur `main` (et sur `test`, si la branche existe) déclenche un déploiement Netlify
   payant, environ 15 crédits. Le travail d'une séance reste en commits locaux, avec **un seul push en fin de séance,
   après l'accord de Laurent**. Les branches de travail sans site Netlify relié peuvent être poussées librement pour ne
   rien perdre.
3. **« go prod »** : avant tout push sur `main` (production), [règle à compléter : le message de Laurent s'arrête ici].
