-- Actions du jour des coachs : ce qui a été traité ou reporté (les actions elles-mêmes sont calculées d'après les données).
create table if not exists public.actions_coach (
  cle text primary key,                  -- type:adherent:période, ex. inactif:<id>:2026-12-07
  adherent_id uuid references public.adherents(id) on delete cascade,
  type text not null,
  statut text not null check (statut in ('fait', 'reporte')),
  reporte_au date,
  note text,
  fait_par uuid references public.profiles(id) default auth.uid(),
  fait_le timestamptz not null default now()
);
alter table public.actions_coach enable row level security;
drop policy if exists actions_coach_staff on public.actions_coach;
create policy actions_coach_staff on public.actions_coach for all to authenticated using (interne.est_staff()) with check (interne.est_staff());
grant select, insert, update, delete on public.actions_coach to authenticated;
