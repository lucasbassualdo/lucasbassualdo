# Backend da vitrine de achadinhos (Supabase)

## 1. Banco
SQL Editor > New query > cole `migrations/20261206000000_achadinhos.sql` > Run.

Depois cadastre quem pode publicar (troque pelo e-mail da Gey):
```sql
insert into public.admins (email) values ('email-da-gey@exemplo.com');
```
E crie o login dela em Authentication > Users > Add user (e-mail + senha, "Auto Confirm User").
Em Authentication > Sign In / Providers, desligue "Allow new users to sign up".

## 1b. Fotos
Rode também `migrations/20261207000000_fotos.sql` (cria o espaço das fotos e prints).

## 2. IA do assistente
Crie uma chave em console.anthropic.com (API Keys) e salve em Edge Functions > Secrets como `ANTHROPIC_API_KEY`.
Custo estimado: alguns centavos por anúncio.

## 2b. App do Mercado Livre (opcional, melhora os dados)
A API do Mercado Livre exige um app (developers.mercadolivre.com.br > Criar aplicação).
Guarde o Client ID e o Client Secret nos secrets das funções (Edge Functions > Secrets):
- `ML_CLIENT_ID`
- `ML_CLIENT_SECRET`

## 3. Funções
```
supabase functions deploy assistente
supabase functions deploy ml-importar
supabase functions deploy ml-atualizar-precos
```

## 4. Atualização automática de preços (4x por dia)
No SQL Editor (a chave usada é a anon public, que não é secreta):
```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('atualizar-precos', '17 */6 * * *', $$
  select net.http_post(
    url := 'https://efsugbzhpdashxyfqhop.supabase.co/functions/v1/ml-atualizar-precos',
    headers := jsonb_build_object('Authorization', 'Bearer ANON_KEY')
  );
$$);
```

## 5. Site
Preencha `site/achadinhos/config.js` com a Project URL e a anon public key.

Sem editor/CLI: os arquivos de `colar-no-painel/` são as funções em arquivo único, para colar no editor do painel do Supabase.
