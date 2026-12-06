-- Rappels : « À apporter » par activité, et notifications sur le téléphone (Web Push).
-- File « notifications » comme pour les e-mails : la base ajoute, la fonction « notifier » envoie chaque minute.

alter table activities add column if not exists a_apporter text;
update activities set a_apporter = case
  when nom ilike 'EMS%' then 'Une bouteille d''eau. La tenue EMS est fournie : venez bien hydraté, sans bijoux ni montre.'
  when nom ilike 'Pilates%' then 'Une tenue souple, des chaussettes et une bouteille d''eau.'
  when nom ilike 'Cardio boxe%' then 'Une tenue de sport, des baskets propres, une serviette, de l''eau, et vos gants si vous en avez.'
  when nom ilike 'Cryo%' then 'Des chaussettes et des vêtements secs. Retirez vos bijoux ; le reste est fourni.'
  when nom ilike 'Relaxation%' then null
  else 'Une tenue de sport, des baskets propres, une serviette et une bouteille d''eau.' end
 where a_apporter is null;

-- Appareils abonnés (un par navigateur ou téléphone).
create table if not exists push_abonnements (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null default auth.uid() references profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  appareil text,
  cree_le timestamptz not null default now()
);
alter table push_abonnements enable row level security;
create policy push_soi on push_abonnements for all to authenticated
  using (profile_id = auth.uid()) with check (profile_id = auth.uid());

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  type text not null,
  titre text not null,
  corps text,
  lien text default '/',
  statut text not null default 'en_attente' check (statut in ('en_attente','envoye','sans_appareil','erreur')),
  erreur text,
  cree_le timestamptz not null default now(),
  envoye_le timestamptz
);
create index if not exists notifications_attente on notifications(statut) where statut = 'en_attente';
alter table notifications enable row level security;
create policy notifications_lecture on notifications for select to authenticated using (profile_id = auth.uid() or interne.est_staff());

-- Clés VAPID : la clé privée reste dans le coffre de la base, lue seulement par la fonction d'envoi.
create or replace function public.push_cle_privee() returns text
language sql stable security definer set search_path = public as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'vapid_privee'
$$;
revoke all on function public.push_cle_privee() from anon, authenticated, public;
grant execute on function public.push_cle_privee() to service_role;

create or replace function interne.notifier(p_profil uuid, p_type text, p_titre text, p_corps text, p_lien text default '/')
returns void language sql security definer set search_path = public as $$
  insert into notifications (profile_id, type, titre, corps, lien)
  select p_profil, p_type, p_titre, p_corps, coalesce(p_lien, '/') where p_profil is not null
$$;

create or replace function interne.envoyer_push() returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from notifications where statut = 'en_attente') then
    perform net.http_post(
      url := 'https://bcjexzmngpsmzkqynega.supabase.co/functions/v1/notifier',
      headers := jsonb_build_object('Content-Type', 'application/json',
                   'x-twozap-cle', (select decrypted_secret from vault.decrypted_secrets where name = 'courriel_cle')),
      body := '{}'::jsonb);
  end if;
end $$;
select cron.schedule('twozap-push', '* * * * *', 'select interne.envoyer_push()');

-- Rappel de la veille : e-mail + notification, avec « À apporter ».
create or replace function interne.rappels_seances() returns integer
language plpgsql security definer set search_path = public as $$
declare b record; n int := 0; v_sujet text;
begin
  for b in
    select bk.id, bk.adherent_id, s.debut, ac.nom as activite, ac.a_apporter, a.profile_id, p.prenom
      from bookings bk join slots s on s.id = bk.slot_id join activities ac on ac.id = s.activity_id
      join adherents a on a.id = bk.adherent_id join profiles p on p.id = a.profile_id
     where bk.statut = 'reservee' and bk.rappel_envoye_le is null
       and s.debut > now() and s.debut <= now() + make_interval(hours => interne.reglage_num('rappel_veille_h', 24)::int)
  loop
    v_sujet := 'Rappel : ' || b.activite || ', ' || interne.date_fr(b.debut);
    perform interne.email_profil(b.profile_id, b.adherent_id, 'rappel', v_sujet,
      interne.email_html(v_sujet, 'Bonjour ' || coalesce(b.prenom, '') || ',<br><br>À bientôt pour votre séance <b>' || b.activite || '</b>, le <b>'
        || interne.date_fr(b.debut) || '</b>.'
        || case when b.a_apporter is not null then '<br><br><b>À apporter :</b> ' || b.a_apporter else '' end
        || '<br><br>Un empêchement ? Annulez depuis l''appli pour libérer la place.', 'Voir mes séances', '/seances'));
    perform interne.notifier(b.profile_id, 'rappel', b.activite || ', ' || interne.date_fr(b.debut),
      coalesce('À apporter : ' || b.a_apporter, 'À bientôt ! Un empêchement ? Annulez depuis l''appli.'), '/seances');
    update bookings set rappel_envoye_le = now() where id = b.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Liste d'attente : place obtenue.
create or replace function interne.push_attente() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if new.statut = 'inscrit' and old.statut = 'attente' then
    select a.profile_id, ac.nom, s.debut into r from adherents a, slots s join activities ac on ac.id = s.activity_id
     where a.id = new.adherent_id and s.id = new.slot_id;
    perform interne.notifier(r.profile_id, 'attente', 'Une place s''est libérée', 'Vous êtes inscrit : ' || r.nom || ', ' || interne.date_fr(r.debut) || '.', '/seances');
  end if;
  return new;
end $$;
drop trigger if exists push_attente on liste_attente;
create trigger push_attente after update of statut on liste_attente for each row execute function interne.push_attente();

-- Séance déplacée.
create or replace function interne.push_slot_deplace() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.debut is distinct from old.debut then
    perform interne.notifier(a.profile_id, 'deplacement', 'Séance déplacée',
      ac.nom || ' : maintenant ' || interne.date_fr(new.debut) || '.', '/seances')
      from bookings b join adherents a on a.id = b.adherent_id, activities ac
     where b.slot_id = new.id and b.statut = 'reservee' and ac.id = new.activity_id;
  end if;
  return new;
end $$;
drop trigger if exists push_slot_deplace on slots;
create trigger push_slot_deplace after update of debut on slots for each row execute function interne.push_slot_deplace();

-- Nouveau message : à l'adhérent si un coach écrit, sinon à son coach (ou aux coachs).
create or replace function interne.push_message() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_auteur record; v_adh record; v_extrait text;
begin
  select prenom, role into v_auteur from profiles where id = new.auteur_id;
  select a.profile_id, a.coach_id, p.prenom into v_adh from adherents a join profiles p on p.id = a.profile_id where a.id = new.adherent_id;
  v_extrait := case when length(coalesce(new.texte, '')) > 120 then left(new.texte, 117) || '…' else coalesce(nullif(new.texte, ''), 'Photo') end;
  if v_auteur.role in ('coach', 'admin') then
    perform interne.notifier(v_adh.profile_id, 'message', 'Message de ' || coalesce(v_auteur.prenom, 'votre coach'), v_extrait, '/messages');
  else
    perform interne.notifier(p.id, 'message', 'Message de ' || coalesce(v_adh.prenom, 'un adhérent'), v_extrait, '/coach/messages/' || new.adherent_id)
      from profiles p where p.role in ('coach', 'admin') and (v_adh.coach_id is null or p.id = v_adh.coach_id);
  end if;
  return new;
end $$;
drop trigger if exists push_message on messages;
create trigger push_message after insert on messages for each row execute function interne.push_message();
