-- Vitrine de achadinhos da Gey
-- Rode este arquivo uma vez no Supabase: SQL Editor > New query > colar > Run.

create extension if not exists pgcrypto;

-- Quem pode cadastrar (e-mails com login no Supabase Auth)
create table if not exists public.admins (
  email text primary key
);
alter table public.admins enable row level security;
-- sem políticas: ninguém lê ou escreve admins pela API, só pelo painel do Supabase

create table if not exists public.produtos (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),

  -- link de afiliado do Mercado Livre: link central e fonte dos dados
  link_ml text not null,
  ml_item_id text,

  titulo text not null,
  descricao text,
  preco numeric(12,2),
  preco_original numeric(12,2),
  fotos text[] not null default '{}',
  avaliacao_media numeric(3,2),
  avaliacao_total integer,
  categoria text,
  tags text[] not null default '{}',

  -- dia: some no fim do dia | semana: some em 7 dias | achadinho: fica até ser desativado
  tipo text not null default 'achadinho' check (tipo in ('dia', 'semana', 'achadinho')),
  expira_em timestamptz,

  -- outros canais (opcionais)
  link_amazon text,
  link_shopee text,
  link_tiktok text,

  ativo boolean not null default true,       -- a Gey pode pausar
  disponivel boolean not null default true,  -- falso quando o anúncio sai do ar no Mercado Livre
  preco_atualizado_em timestamptz not null default now()
);

create index if not exists produtos_vitrine_idx on public.produtos (ativo, disponivel, expira_em);
create unique index if not exists produtos_ml_item_idx on public.produtos (ml_item_id) where ml_item_id is not null;

create or replace function public.eh_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where email = auth.jwt() ->> 'email');
$$;

alter table public.produtos enable row level security;

drop policy if exists "vitrine publica" on public.produtos;
create policy "vitrine publica" on public.produtos
  for select
  using (ativo and disponivel and (expira_em is null or expira_em > now()));

drop policy if exists "admin le tudo" on public.produtos;
create policy "admin le tudo" on public.produtos
  for select to authenticated
  using (public.eh_admin());

drop policy if exists "admin escreve" on public.produtos;
create policy "admin escreve" on public.produtos
  for all to authenticated
  using (public.eh_admin())
  with check (public.eh_admin());

-- Projetos novos do Supabase não liberam tabelas novas para a API automaticamente.
-- As permissões abaixo só abrem a porta: quem decide o que cada um vê e altera são as políticas (RLS) acima.
grant select on public.produtos to anon, authenticated;
grant insert, update, delete on public.produtos to authenticated;
grant select, insert, update, delete on public.produtos to service_role;
grant execute on function public.eh_admin() to authenticated, service_role;
