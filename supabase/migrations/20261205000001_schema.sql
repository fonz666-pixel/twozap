-- =====================================================================
-- Twozap : schéma de la base (lot 1)
-- Toutes les tables du POC sont créées dès le lot 1 pour éviter de
-- modifier la structure à chaque lot. Les paramètres métier (tarifs,
-- seuils, étapes de méthode, activités) sont des données, pas du code.
-- =====================================================================

create extension if not exists pgcrypto;

-- Schéma interne : fonctions de sécurité, jamais exposé par l'API.
create schema if not exists interne;

-- ---------------------------------------------------------------------
-- Réglages modifiables par les coachs (une ligne par paramètre)
-- ---------------------------------------------------------------------
create table public.reglages (
  cle         text primary key,
  valeur      jsonb not null,
  libelle     text not null,
  hypothese   boolean not null default false,   -- [HYPOTHÈSE] du brief : choix provisoire
  modifie_le  timestamptz not null default now()
);

-- Étapes de la méthode (Écoute, Analyse, Adaptation, Évolution), modifiables.
create table public.methode_etapes (
  id          uuid primary key default gen_random_uuid(),
  ordre       int  not null,
  nom         text not null,
  description text,
  couleur     text
);

-- ---------------------------------------------------------------------
-- Identité (séparée des données de santé, préparation RGPD)
-- ---------------------------------------------------------------------
create table public.profiles (
  id              uuid primary key references auth.users(id) on delete cascade,
  role            text not null default 'adherent' check (role in ('adherent','coach','admin')),
  prenom          text,
  nom             text,
  telephone       text,
  email           text,
  date_naissance  date,
  sexe            text check (sexe in ('F','H','autre')),
  coach_id        uuid references public.profiles(id),
  consentement_le timestamptz,              -- écran de consentement (RGPD)
  created_at      timestamptz not null default now()
);

create table public.adherents (
  id                    uuid primary key default gen_random_uuid(),
  profile_id            uuid unique references public.profiles(id) on delete cascade,
  coach_id              uuid references public.profiles(id),
  public_cible          text not null check (public_cible in ('performance','bien_etre')),
  objectif_principal    text,
  objectifs_secondaires text[] not null default '{}',
  date_entree           date not null default current_date,
  etape_id              uuid references public.methode_etapes(id),
  frequence_cible       numeric(3,1) not null default 2,   -- séances par semaine
  periodicite_bilan_j   int not null default 30,           -- jours entre deux bilans
  statut                text not null default 'actif' check (statut in ('actif','pause','inactif')),
  inbody_id             text unique,                       -- identifiant saisi dans Lookin'Body 120
  created_at            timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Données de santé (tables sensibles)
-- ---------------------------------------------------------------------
-- Contre-indications EMS et cryothérapie : obligatoires avant la première
-- séance concernée ; la réservation reste bloquée tant que valide_le est vide.
create table public.health_screening (
  id                 uuid primary key default gen_random_uuid(),
  adherent_id        uuid not null references public.adherents(id) on delete cascade,
  rempli_le          timestamptz not null default now(),
  reponses           jsonb not null default '{}',   -- cases à cocher (clé -> vrai/faux)
  precisions         text,
  consentement_signe boolean not null default false,
  valide_par         uuid references public.profiles(id),
  valide_le          timestamptz
);

-- Bilans
create table public.assessments (
  id          uuid primary key default gen_random_uuid(),
  adherent_id uuid not null references public.adherents(id) on delete cascade,
  date        timestamptz not null default now(),
  type        text not null check (type in ('initial','mensuel','trimestriel','ponctuel')),
  coach_id    uuid references public.profiles(id),
  notes       text
);

-- Mesures (adherent_id répété pour la sécurité et les courbes)
create table public.measurements (
  id            uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  adherent_id   uuid not null references public.adherents(id) on delete cascade,
  type          text not null,      -- poids, masse_grasse_pct, masse_musculaire, eau, graisse_viscerale, tour_taille, fc_repos...
  valeur        numeric not null,
  unite         text,
  source        text not null default 'saisie' check (source in ('saisie','import_lb120','photo','montre')),
  unique (assessment_id, type)
);

create table public.fitness_tests (
  id            uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  adherent_id   uuid not null references public.adherents(id) on delete cascade,
  test          text not null,      -- vo2max, vma, gainage, souplesse, force...
  resultat      numeric not null,
  unite         text,
  unique (assessment_id, test)
);

-- Zones de fréquence cardiaque issues du test VO2 max
create table public.hr_zones (
  id          uuid primary key default gen_random_uuid(),
  adherent_id uuid not null references public.adherents(id) on delete cascade,
  date        date not null default current_date,
  vo2max      numeric,
  fc_repos    int,
  fc_max      int,
  zones       jsonb not null   -- [{"zone":1,"min":100,"max":120}, ...]
);

-- ---------------------------------------------------------------------
-- Programme et activités
-- ---------------------------------------------------------------------
create table public.activities (
  id                   uuid primary key default gen_random_uuid(),
  nom                  text not null,
  categorie            text,
  duree_min            int not null default 30,
  necessite_screening  boolean not null default false,  -- EMS, cryothérapie
  actif                boolean not null default true,
  ordre                int not null default 0
);

create table public.program_templates (
  id              uuid primary key default gen_random_uuid(),
  nom             text not null,
  public_cible    text check (public_cible in ('performance','bien_etre')),
  description     text,
  duree_semaines  int,
  etapes          jsonb not null default '[]',   -- [{"etape":"Écoute","semaines":2,"objectifs":[...]}]
  activites       uuid[] not null default '{}'
);

create table public.programs (
  id           uuid primary key default gen_random_uuid(),
  adherent_id  uuid not null references public.adherents(id) on delete cascade,
  template_id  uuid references public.program_templates(id),
  debut        date not null default current_date,
  fin          date,
  objectifs    text[] not null default '{}',
  activites    uuid[] not null default '{}',
  notes        text
);

-- ---------------------------------------------------------------------
-- Offres, carnets, séances
-- ---------------------------------------------------------------------
create table public.packages (
  id                uuid primary key default gen_random_uuid(),
  nom               text not null,
  type              text not null default 'carnet' check (type in ('carnet','test','carte_cadeau')),
  nb_seances        int not null default 0,
  prix_cents        int not null,
  avantages         text,
  reserve_nouveaux  boolean not null default false,
  actif             boolean not null default true,
  ordre             int not null default 0
);

create table public.package_purchases (
  id                 uuid primary key default gen_random_uuid(),
  adherent_id        uuid not null references public.adherents(id) on delete cascade,
  package_id         uuid not null references public.packages(id),
  achete_le          timestamptz not null default now(),
  seances_total      int not null,
  seances_restantes  int not null check (seances_restantes >= 0),
  prix_paye_cents    int,
  stripe_payment_id  text
);

create table public.sessions (
  id           uuid primary key default gen_random_uuid(),
  adherent_id  uuid not null references public.adherents(id) on delete cascade,
  activity_id  uuid references public.activities(id),
  coach_id     uuid references public.profiles(id),
  date         timestamptz not null,
  duree_min    int,
  intensite    int check (intensite between 1 and 10),
  ressenti     text,
  note_coach   text,
  purchase_id  uuid references public.package_purchases(id)   -- carnet débité
);

-- Questionnaire de forme (échelles 1 à 5)
create table public.readiness_checks (
  id           uuid primary key default gen_random_uuid(),
  adherent_id  uuid not null references public.adherents(id) on delete cascade,
  date         timestamptz not null default now(),
  sommeil      int not null check (sommeil between 1 and 5),     -- 5 = excellent
  fatigue      int not null check (fatigue between 1 and 5),     -- 5 = épuisé
  douleurs     int not null check (douleurs between 1 and 5),    -- 5 = fortes douleurs
  motivation   int not null check (motivation between 1 and 5),  -- 5 = très motivé
  commentaire  text,
  score        int
);

create table public.slots (
  id           uuid primary key default gen_random_uuid(),
  coach_id     uuid references public.profiles(id),
  activity_id  uuid references public.activities(id),
  debut        timestamptz not null,
  fin          timestamptz not null,
  capacite     int not null default 1
);

create table public.bookings (
  id           uuid primary key default gen_random_uuid(),
  slot_id      uuid not null references public.slots(id) on delete cascade,
  adherent_id  uuid not null references public.adherents(id) on delete cascade,
  statut       text not null default 'reservee' check (statut in ('reservee','annulee','honoree','absente')),
  created_at   timestamptz not null default now(),
  unique (slot_id, adherent_id)
);

-- ---------------------------------------------------------------------
-- Boutique, promos, contenus, messages
-- ---------------------------------------------------------------------
create table public.products (
  id           uuid primary key default gen_random_uuid(),
  nom          text not null,
  description  text,
  prix_cents   int not null,
  stock        int,
  image_url    text,
  actif        boolean not null default true
);

create table public.orders (
  id                 uuid primary key default gen_random_uuid(),
  adherent_id        uuid not null references public.adherents(id) on delete cascade,
  statut             text not null default 'en_attente' check (statut in ('en_attente','payee','annulee')),
  total_cents        int not null,
  lignes             jsonb not null default '[]',
  stripe_session_id  text,
  created_at         timestamptz not null default now()
);

create table public.promotions (
  id          uuid primary key default gen_random_uuid(),
  titre       text not null,
  texte       text,
  visuel_url  text,
  debut       date not null,
  fin         date not null,
  cible       text not null default 'tous'
              check (cible in ('tous','performance','bien_etre','carnet_bientot_vide','nouveaux','inactifs')),
  code        text,
  remise_pct  int check (remise_pct between 0 and 100),
  actif       boolean not null default true
);

create table public.contents (
  id            uuid primary key default gen_random_uuid(),
  type          text not null check (type in ('video','article')),
  titre         text not null,
  theme         text not null check (theme in ('technique','recuperation','nutrition','actus')),
  url           text,
  resume        text,
  mis_en_avant  boolean not null default false,
  publie_le     timestamptz not null default now()
);

create table public.messages (
  id           uuid primary key default gen_random_uuid(),
  adherent_id  uuid not null references public.adherents(id) on delete cascade,
  auteur_id    uuid not null references public.profiles(id),
  texte        text not null,
  lu           boolean not null default false,
  created_at   timestamptz not null default now()
);

-- Données des montres (préparé pour la V1, simulé dans le POC)
create table public.device_data (
  id           uuid primary key default gen_random_uuid(),
  adherent_id  uuid not null references public.adherents(id) on delete cascade,
  source       text not null,      -- apple_sante, health_connect, simulation
  type         text not null,      -- fc_repos, vfc, sommeil_h, pas
  date         date not null,
  valeur       numeric not null,
  unique (adherent_id, source, type, date)
);

-- Correspondance des colonnes du fichier Lookin'Body 120 -> type de mesure
create table public.inbody_column_map (
  id               uuid primary key default gen_random_uuid(),
  colonne_fichier  text not null unique,   -- intitulé exact de la colonne exportée
  champ            text not null,          -- inbody_id, nom, date_test, ou un type de mesure
  unite            text,
  actif            boolean not null default true
);

-- Index utiles
create index on public.adherents (coach_id);
create index on public.assessments (adherent_id, date);
create index on public.measurements (adherent_id, type);
create index on public.sessions (adherent_id, date);
create index on public.readiness_checks (adherent_id, date);
create index on public.package_purchases (adherent_id);
create index on public.device_data (adherent_id, type, date);
create index on public.messages (adherent_id, created_at);
create index on public.slots (debut);
