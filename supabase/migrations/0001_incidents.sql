create table public.incidents (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  callsign text not null check (callsign ~ '^[A-Z]{2,10}-[A-Z]{2,10}-[0-9]{2}$'),
  tier text not null check (tier in ('platinum', 'gold', 'silver')),
  injury text not null check (injury in ('gunshot', 'blade', 'cyberware', 'crash', 'burnout', 'caffeine')),
  district text not null check (district in ('hongdae', 'jongno', 'itaewon', 'yeouido', 'gangnam', 'jamsil')),
  x numeric not null check (x between 0 and 100),
  y numeric not null check (y between 0 and 100),
  threat smallint not null check (threat between 1 and 5),
  squad_id smallint not null check (squad_id between 1 and 5),
  distance_km numeric not null check (distance_km between 0 and 100),
  eta_seconds integer not null check (eta_seconds between 1 and 180),
  squad_size smallint not null check (squad_size between 1 and 12),
  loadout text not null check (loadout in (
    'Medkit, sidearms',
    'Trauma kit, SMGs, recon drone',
    'Surgical pod, rifles, heavy armour, gunship cover'
  ))
);

create index incidents_created_at_idx on public.incidents (created_at desc);

alter table public.incidents enable row level security;

create policy "Anyone can read incidents"
  on public.incidents for select
  to anon, authenticated
  using (true);

create policy "Anyone can report an incident"
  on public.incidents for insert
  to anon, authenticated
  with check (true);

-- Read and insert only. id and created_at always come from the database.
revoke all on public.incidents from anon, authenticated;
grant select on public.incidents to anon, authenticated;
grant insert (
  callsign, tier, injury, district, x, y, threat,
  squad_id, distance_km, eta_seconds, squad_size, loadout
) on public.incidents to anon, authenticated;

alter publication supabase_realtime add table public.incidents;
