-- Fila de produtos enviados pelo botão "Mandar pra Genally" (bookmarklet), esperando a Gey aprovar.
-- Só a admin vê e mexe.
create table if not exists public.fila (
  id uuid primary key default gen_random_uuid(),
  dados jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.fila enable row level security;

drop policy if exists "admin cuida da fila" on public.fila;
create policy "admin cuida da fila" on public.fila
  for all to authenticated
  using (public.eh_admin())
  with check (public.eh_admin());

grant select, insert, update, delete on public.fila to authenticated;
grant select, insert, update, delete on public.fila to service_role;

-- Ajustes do painel (ex.: códigos de afiliado da Gey para gerar o link de afiliado sozinho). Só a admin.
create table if not exists public.ajustes (
  chave text primary key,
  valor jsonb not null,
  atualizado_em timestamptz not null default now()
);
alter table public.ajustes enable row level security;
drop policy if exists "admin cuida dos ajustes" on public.ajustes;
create policy "admin cuida dos ajustes" on public.ajustes
  for all to authenticated
  using (public.eh_admin())
  with check (public.eh_admin());
grant select, insert, update, delete on public.ajustes to authenticated;
grant select, insert, update, delete on public.ajustes to service_role;
