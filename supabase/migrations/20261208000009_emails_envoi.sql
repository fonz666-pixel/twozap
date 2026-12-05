-- Envoi automatique des e-mails : chaque minute, la base appelle la fonction « courriel ».
-- La clé d'appel est générée ici et gardée dans le coffre (vault) : elle ne sort jamais de la base.
create extension if not exists pg_net;
create extension if not exists pg_cron;

select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'courriel_cle', 'Clé d''appel de la fonction courriel par pg_cron')
 where not exists (select 1 from vault.secrets where name = 'courriel_cle');

/** Vérifie la clé envoyée par la tâche planifiée (appelée par la fonction avec la clé de service). */
create or replace function public.courriel_cle_ok(p_cle text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'courriel_cle' and decrypted_secret = p_cle)
$$;
revoke all on function public.courriel_cle_ok(text) from anon, authenticated, public;
grant execute on function public.courriel_cle_ok(text) to service_role;

/** Appelle la fonction d'envoi s'il y a des e-mails en attente. */
create or replace function interne.envoyer_emails() returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from emails where statut = 'en_attente') then
    perform net.http_post(
      url := 'https://bcjexzmngpsmzkqynega.supabase.co/functions/v1/courriel',
      headers := jsonb_build_object('Content-Type', 'application/json',
                   'x-twozap-cle', (select decrypted_secret from vault.decrypted_secrets where name = 'courriel_cle')),
      body := '{}'::jsonb);
  end if;
end $$;

select cron.schedule('twozap-emails', '* * * * *', 'select interne.envoyer_emails()');
select cron.schedule('twozap-rappels', '*/15 * * * *', 'select interne.rappels_seances()');
