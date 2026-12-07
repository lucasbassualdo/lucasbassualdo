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
