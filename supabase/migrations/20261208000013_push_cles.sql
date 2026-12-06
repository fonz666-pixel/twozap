-- Clés VAPID générées par la fonction « notifier » à son premier appel ; abonnement d'un appareil.
create or replace function public.push_enregistrer_cles(p_publique text, p_privee text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from vault.secrets where name = 'vapid_privee') then return; end if;
  perform vault.create_secret(p_privee, 'vapid_privee', 'Clé privée VAPID des notifications Twozap');
  insert into reglages (cle, valeur, libelle) values ('push_cle_publique', to_jsonb(p_publique), 'Clé publique des notifications (générée automatiquement)')
  on conflict (cle) do update set valeur = excluded.valeur;
end $$;
revoke all on function public.push_enregistrer_cles(text, text) from anon, authenticated, public;
grant execute on function public.push_enregistrer_cles(text, text) to service_role;

create or replace function public.push_cle_publique() returns text
language sql stable security definer set search_path = public as $$
  select valeur #>> '{}' from reglages where cle = 'push_cle_publique'
$$;
grant execute on function public.push_cle_publique() to authenticated;

create or replace function public.push_abonner(p_endpoint text, p_p256dh text, p_auth text, p_appareil text default null) returns void
language sql security definer set search_path = public as $$
  insert into push_abonnements (profile_id, endpoint, p256dh, auth, appareil)
  select auth.uid(), p_endpoint, p_p256dh, p_auth, p_appareil where auth.uid() is not null
  on conflict (endpoint) do update set profile_id = excluded.profile_id, p256dh = excluded.p256dh, auth = excluded.auth, appareil = excluded.appareil
$$;
grant execute on function public.push_abonner(text, text, text, text) to authenticated;
