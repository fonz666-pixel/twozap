-- Présence automatique : les coachs ne marquent que les absents.
-- À la fin de la séance, une réservation encore « réservée » passe « présent » (séance créée, carnet débité),
-- et un invité « prévu » passe « venu ». Le coach peut corriger dans les deux sens, le carnet suit.

-- Carnet débité au titre d'une absence (pour le recréditer si le coach corrige en « présent »).
alter table public.bookings add column if not exists carnet_absence uuid references public.package_purchases(id) on delete set null;

/** Recrédite une séance sur un carnet. */
create or replace function interne.recrediter(p_carnet uuid) returns void
language sql security definer set search_path = public as $$
  update package_purchases set seances_restantes = seances_restantes + 1 where id = p_carnet;
$$;

/** Passe en « présent » les réservations terminées sans pointage, et en « venu » les invités prévus. */
create or replace function interne.valider_presences() returns integer
language plpgsql security definer set search_path = public as $$
declare x record; v_n int := 0;
begin
  for x in select bk.id from bookings bk join slots s on s.id = bk.slot_id
            where bk.statut = 'reservee' and coalesce(bk.fin, s.fin) <= now()
              and coalesce(bk.fin, s.fin) > now() - interval '30 days'
            order by coalesce(bk.debut, s.debut) loop
    perform interne.honorer(x.id);
    v_n := v_n + 1;
  end loop;
  update invites i set statut = 'venu'
    from slots s where s.id = i.slot_id and i.statut = 'prevu' and s.fin <= now() and s.fin > now() - interval '30 days';
  return v_n;
end $$;

/**
 * Pointage par le coach, et correction après coup.
 * Présent : séance créée et débitée (une absence déjà décomptée est recréditée).
 * Absent : séance annulée si elle avait été validée (carnet recrédité), puis absence décomptée selon le réglage.
 */
create or replace function public.pointer_coach(p_booking uuid, p_present boolean) returns void
language plpgsql security definer set search_path = public as $$
declare b record; v_carnet uuid;
begin
  if not interne.est_staff() then raise exception 'Réservé aux coachs'; end if;
  select * into b from bookings where id = p_booking for update;
  if b.id is null then raise exception 'Réservation introuvable'; end if;

  if p_present then
    if b.statut = 'absente' then
      if b.carnet_absence is not null then perform interne.recrediter(b.carnet_absence); end if;
      update bookings set carnet_absence = null where id = p_booking;   -- sans repasser par « réservée » (pas d'e-mail)
    end if;
    if b.statut in ('reservee','absente') then perform interne.honorer(p_booking); end if;
    return;
  end if;

  if b.statut not in ('reservee','honoree') then return; end if;
  if b.statut = 'honoree' and b.session_id is not null then
    select purchase_id into v_carnet from sessions where id = b.session_id;
    if v_carnet is not null then perform interne.recrediter(v_carnet); end if;
    delete from sessions where id = b.session_id;
  end if;
  v_carnet := null;
  if b.avantage_id is null and interne.reglage_num('absence_decomptee', 1) = 1 then
    v_carnet := interne.debiter(b.adherent_id);
  end if;
  update bookings set statut = 'absente', session_id = null, carnet_absence = v_carnet, modifie_le = now() where id = p_booking;
end $$;
grant execute on function public.pointer_coach(uuid, boolean) to authenticated;

-- Toutes les 15 minutes.
select cron.unschedule('twozap-presences') where exists (select 1 from cron.job where jobname = 'twozap-presences');
select cron.schedule('twozap-presences', '*/15 * * * *', $$select interne.valider_presences()$$);
