-- Métricas da vitrine (Dash do painel): visitas, produtos abertos e cliques nos botões das lojas.
-- Não guarda nada pessoal: só um código aleatório por navegador (para contar pessoas únicas),
-- a origem da visita (Instagram, WhatsApp…) e qual produto/loja foi clicado.
-- Rode uma vez no Supabase: SQL Editor > New query > colar > Run. Pode rodar de novo sem problema.

create table if not exists public.eventos (
  id bigint generated always as identity primary key,
  criado_em timestamptz not null default now(),
  tipo text not null check (tipo in ('visita', 'produto', 'clique')),  -- visita = página aberta; produto = abriu o detalhe; clique = foi para a loja
  visitante text not null check (char_length(visitante) between 8 and 40),
  produto_id uuid,
  loja text check (loja in ('ml', 'amazon', 'shopee', 'tiktok')),
  origem text check (char_length(origem) <= 40),
  pagina text check (char_length(pagina) <= 160)
);

create index if not exists eventos_criado_idx on public.eventos (criado_em);

alter table public.eventos enable row level security;

-- Qualquer visitante registra um evento (só inserir, sempre com a hora do servidor)
drop policy if exists "vitrine registra eventos" on public.eventos;
create policy "vitrine registra eventos" on public.eventos
  for insert to anon, authenticated
  with check (criado_em > now() - interval '1 minute' and criado_em < now() + interval '1 minute');

-- Só a admin lê ou apaga
drop policy if exists "admin le eventos" on public.eventos;
create policy "admin le eventos" on public.eventos
  for select to authenticated using (public.eh_admin());
drop policy if exists "admin apaga eventos" on public.eventos;
create policy "admin apaga eventos" on public.eventos
  for delete to authenticated using (public.eh_admin());

grant insert on public.eventos to anon, authenticated;
grant select, delete on public.eventos to authenticated;
grant all on public.eventos to service_role;

-- Relatório do Dash: resumo de hoje / semana / mês e detalhes dos últimos N dias (horário de Brasília)
create or replace function public.painel_dash(dias int default 30)
returns json
language plpgsql stable security definer
set search_path = public
as $$
declare
  tz constant text := 'America/Sao_Paulo';
  hoje date := (now() at time zone tz)::date;
  ini_semana date := date_trunc('week', (now() at time zone tz))::date;  -- segunda-feira
  ini_mes date := date_trunc('month', (now() at time zone tz))::date;
  desde date := hoje - (greatest(1, least(coalesce(dias, 30), 366)) - 1);
  inicio date := least(desde, ini_semana, ini_mes, hoje - 1);
  resultado json;
begin
  if not public.eh_admin() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;

  with ev as (
    select e.*, (e.criado_em at time zone tz)::date as dia
    from public.eventos e
    where e.criado_em >= (inicio::timestamp at time zone tz)
  ),
  periodos(nome, ini, fim) as (
    values ('hoje', hoje, hoje), ('ontem', hoje - 1, hoje - 1), ('semana', ini_semana, hoje),
           ('mes', ini_mes, hoje), ('periodo', desde, hoje)
  )
  select json_build_object(
    'hoje', hoje,
    'desde', desde,
    'resumo', (
      select json_object_agg(p.nome, json_build_object(
        'visitantes', (select count(distinct visitante) from ev where tipo = 'visita' and dia between p.ini and p.fim),
        'acessos',    (select count(*) from ev where tipo = 'visita'  and dia between p.ini and p.fim),
        'vistos',     (select count(*) from ev where tipo = 'produto' and dia between p.ini and p.fim),
        'cliques',    (select count(*) from ev where tipo = 'clique'  and dia between p.ini and p.fim)
      ))
      from periodos p
    ),
    'diario', (
      select json_agg(json_build_object(
        'dia', d.dia,
        'visitantes', coalesce(x.visitantes, 0), 'acessos', coalesce(x.acessos, 0),
        'vistos', coalesce(x.vistos, 0), 'cliques', coalesce(x.cliques, 0)
      ) order by d.dia)
      from (select generate_series(desde, hoje, interval '1 day')::date as dia) d
      left join (
        select dia,
          count(distinct visitante) filter (where tipo = 'visita') as visitantes,
          count(*) filter (where tipo = 'visita')  as acessos,
          count(*) filter (where tipo = 'produto') as vistos,
          count(*) filter (where tipo = 'clique')  as cliques
        from ev group by dia
      ) x using (dia)
    ),
    'produtos', (
      select coalesce(json_agg(t), '[]') from (
        select ev.produto_id as id, coalesce(pr.titulo, '(produto removido)') as titulo,
          count(*) filter (where ev.tipo = 'clique')  as cliques,
          count(*) filter (where ev.tipo = 'produto') as vistos
        from ev left join public.produtos pr on pr.id = ev.produto_id
        where ev.dia >= desde and ev.produto_id is not null
        group by ev.produto_id, pr.titulo
        order by cliques desc, vistos desc
        limit 10
      ) t
    ),
    'lojas', (
      select coalesce(json_agg(t), '[]') from (
        select loja, count(*) as cliques from ev
        where tipo = 'clique' and dia >= desde and loja is not null
        group by loja order by cliques desc
      ) t
    ),
    'origens', (
      select coalesce(json_agg(t), '[]') from (
        select coalesce(nullif(origem, ''), 'Direto') as origem, count(distinct visitante) as visitantes from ev
        where tipo = 'visita' and dia >= desde
        group by 1 order by visitantes desc limit 8
      ) t
    )
  ) into resultado;

  return resultado;
end;
$$;

revoke all on function public.painel_dash(int) from public, anon;
grant execute on function public.painel_dash(int) to authenticated;
