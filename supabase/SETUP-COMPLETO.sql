-- SETUP COMPLETO dos Achadinhos da Gey
-- Pode rodar quantas vezes quiser: nada é apagado nem duplicado.
-- Supabase > SQL Editor > New query > colar tudo > Run.
-- Depois, confira no final se o seu e-mail está na tabela admins (troque o e-mail de exemplo).

-- ===== migrations/20261206000000_achadinhos.sql =====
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

-- ===== migrations/20261207000000_fotos.sql =====
-- Espaço para as fotos e prints que a Gey anexa no painel.
-- Leitura pública (a vitrine mostra as fotos); envio e exclusão só para admins.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', true, 5242880, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

drop policy if exists "admin envia fotos" on storage.objects;
create policy "admin envia fotos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'fotos' and public.eh_admin());

drop policy if exists "admin apaga fotos" on storage.objects;
create policy "admin apaga fotos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'fotos' and public.eh_admin());

-- ===== migrations/20261208000000_categorias.sql =====
-- Categorias editáveis pela Gey no painel + ajuste nas permissões de fotos.
create table if not exists public.categorias (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  imagem text,
  ordem integer not null default 0,
  ativa boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists categorias_nome_idx on public.categorias (lower(nome));

alter table public.categorias enable row level security;

drop policy if exists "categorias publicas" on public.categorias;
create policy "categorias publicas" on public.categorias for select using (true);

drop policy if exists "admin edita categorias" on public.categorias;
create policy "admin edita categorias" on public.categorias
  for all to authenticated
  using (public.eh_admin())
  with check (public.eh_admin());

grant select on public.categorias to anon, authenticated;
grant insert, update, delete on public.categorias to authenticated;
grant select, insert, update, delete on public.categorias to service_role;

-- Lista inicial (só entra se a tabela estiver vazia)
insert into public.categorias (nome, imagem, ordem)
select * from (values
  ('Casa', 'img/cat-casa.webp', 10),
  ('Mesa', 'img/cat-mesa.webp', 20),
  ('Banho', 'img/cat-banho.webp', 30),
  ('Saúde', 'img/cat-saude.webp', 40),
  ('Bem-estar', 'img/cat-fitness.webp', 50),
  ('Beleza', 'img/cat-beleza.webp', 60),
  ('Acessórios', 'img/cat-moda.webp', 70),
  ('Moda infantil', 'img/cat-bebes.webp', 80),
  ('Moda praia', 'img/cat-moda-praia.webp', 90),
  ('Lingerie', 'img/cat-lingerie.webp', 100),
  ('Moda masculina', 'img/cat-moda-masculina.webp', 110),
  ('Calçados', 'img/cat-calcados.webp', 120),
  ('Decoração', 'img/cat-decoracao.webp', 130),
  ('Volta às aulas', 'img/cat-volta-as-aulas.webp', 140)
) as v(nome, imagem, ordem)
where not exists (select 1 from public.categorias);

-- O envio de fotos também precisa poder "ler" o arquivo recém-criado (insert ... returning).
drop policy if exists "admin le fotos" on storage.objects;
create policy "admin le fotos" on storage.objects
  for select to authenticated
  using (bucket_id = 'fotos' and public.eh_admin());

drop policy if exists "admin atualiza fotos" on storage.objects;
create policy "admin atualiza fotos" on storage.objects
  for update to authenticated
  using (bucket_id = 'fotos' and public.eh_admin());

-- ===== migrations/20261209000000_lojas.sql =====
-- Anúncio pode começar por qualquer loja (Mercado Livre, Amazon, Shopee ou TikTok Shop):
-- o link do Mercado Livre deixa de ser obrigatório, mas todo anúncio precisa de pelo menos um link de compra.
alter table public.produtos alter column link_ml drop not null;

alter table public.produtos drop constraint if exists produtos_um_link;
alter table public.produtos add constraint produtos_um_link
  check (coalesce(link_ml, link_amazon, link_shopee, link_tiktok) is not null);

-- ===== migrations/20261210000000_fila.sql =====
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

-- ===== conferência =====
-- 1) Seu e-mail de login precisa estar aqui para publicar. Descomente, troque e rode:
-- insert into public.admins (email) values ('email-da-gey@exemplo.com') on conflict do nothing;
-- 2) Veja quem é admin hoje:
select email as admins_cadastrados from public.admins;

-- ===== migrations/20261211000000_categorias_novas.sql =====
-- Novos nomes de categorias (dez/2026). Os produtos vão junto com a categoria.
--   Casa → Cozinha · Mesa → Eletrodomésticos · Saúde → Skin Care · Beleza → Make Up · nova: Perfumaria
-- Pode rodar mais de uma vez: o que já foi trocado é ignorado.
do $$
declare
  t record;
begin
  for t in select * from (values
    ('Casa',   'Cozinha',          'img/cat-casa.webp',   'img/cat-casa.webp'),
    ('Mesa',   'Eletrodomésticos', 'img/cat-mesa.webp',   'img/cat-eletrodomesticos.webp'),
    ('Saúde',  'Skin Care',        'img/cat-saude.webp',  'img/cat-beleza.webp'),
    ('Beleza', 'Make Up',          'img/cat-beleza.webp', 'img/cat-make-up.webp')
  ) as v(antigo, novo, img_antiga, img_nova)
  loop
    update public.produtos set categoria = t.novo where lower(categoria) = lower(t.antigo);
    if exists (select 1 from public.categorias where lower(nome) = lower(t.novo)) then
      -- a categoria nova já existe: os produtos já foram para ela; some com a antiga
      delete from public.categorias where lower(nome) = lower(t.antigo);
    else
      update public.categorias
         set nome = t.novo,
             imagem = case when imagem is null or imagem = t.img_antiga then t.img_nova else imagem end
       where lower(nome) = lower(t.antigo);
    end if;
  end loop;

  insert into public.categorias (nome, imagem, ordem)
  select 'Perfumaria', 'img/cat-perfumaria.webp',
         coalesce((select ordem from public.categorias where lower(nome) = 'make up'), 60) + 5
  where not exists (select 1 from public.categorias where lower(nome) = 'perfumaria');
end $$;
