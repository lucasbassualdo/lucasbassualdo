# Backend da vitrine de achadinhos (Supabase)

## 1. Banco (tudo de uma vez)
SQL Editor > New query > cole o arquivo **`SETUP-COMPLETO.sql`** > Run.
Ele cria/atualiza tabelas, permissões, o espaço de fotos e as categorias. Pode rodar de novo sem medo: não apaga nem duplica nada.

Depois cadastre quem pode publicar (troque pelo e-mail da Gey):
```sql
insert into public.admins (email) values ('email-da-gey@exemplo.com');
```
E crie o login dela em Authentication > Users > Add user (e-mail + senha, "Auto Confirm User").
Em Authentication > Sign In / Providers, desligue "Allow new users to sign up".

## 2. IA do assistente
Crie uma chave em console.anthropic.com (API Keys) e salve em Edge Functions > Secrets como `ANTHROPIC_API_KEY`.
Custo estimado: alguns centavos por anúncio.

## 2b. App do Mercado Livre (hoje indisponível)
Por enquanto o Mercado Livre não deixa criar o app, e a API dele não responde mais sem app (itens, produtos e busca dão 401/403; só categorias funciona). Por isso a função `assistente` pede ao próprio Claude que abra o link com as ferramentas web dele (`web_fetch`/`web_search`, que rodam na Anthropic) e leia título, preço, avaliações e fotos da página. Se o Mercado Livre bloquear essa leitura, o chat pede o print do anúncio (ou foto + nome + preço). A atualização automática de preços só age em produtos com `ml_item_id`; sem ele, ignora o produto sem erro e sem tirá-lo da vitrine.
Se um dia o app existir, salve os secrets abaixo e mude `LEITURA_AUTOMATICA_ML` para `true` em `comum.js` (raiz).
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
Preencha `config.js` (raiz) com a Project URL e a anon public key.

Sem editor/CLI: os arquivos de `colar-no-painel/` são as funções em arquivo único, para colar no editor do painel do Supabase.

## Se algo der erro no painel
- **"ainda não está instalada no Supabase"**: a função (assistente ou ml-importar) não foi publicada. O painel continua funcionando: o chat monta o anúncio com perguntas.
- **Foto anexa mas aparece aviso de "foto guardada dentro do anúncio"**: o espaço de fotos não existe. Rode o `SETUP-COMPLETO.sql`.
- **"Sua conta ainda não está liberada como admin"**: o e-mail do login não está na tabela `admins`.
- **Categorias não editam**: rode o `SETUP-COMPLETO.sql` (cria a tabela `categorias`).
