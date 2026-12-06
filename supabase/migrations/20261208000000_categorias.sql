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
