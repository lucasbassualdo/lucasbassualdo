# Achadinhos da Gey (site)

- `index.html` (raiz, https://genally.com.br/): vitrine pública com cara de e-commerce: banners, especial de Natal & Ano Novo, categorias, promo do dia (com contagem regressiva), promo da semana, maiores descontos, achadinhos e busca com filtros. A URL guarda o filtro, então dá pra divulgar links como `?cat=Beleza`, `?tipo=dia`, `?tag=natal` ou `?q=air fryer`.
- `acesso/painel/` (index.html, admin.js, admin.css, coletor.js): painel da Gey, em https://genally.com.br/acesso/painel/. Chat que monta o anúncio a partir do link do Mercado Livre (+ print, foto ou áudio), pergunta tipo, categoria, especial de Natal e outros canais, e publica. Também gerencia as categorias do menu.
- `img/`: banners e imagens das categorias (geradas no Magnific).
- `comum.js` > `GRUPOS`: departamentos do menu (Beleza & Bem-estar, Casa, Moda, Infantil & Escola). Cada categoria cai no departamento pela lista `cats` ou pelas palavras de `pistas`; a que não encaixar vai para "Mais". No menu só aparecem categorias com produto. Cada departamento tem página própria: `?grupo=beleza`, `?grupo=casa`, `?grupo=moda`, `?grupo=infantil`. O botão "Ofertas" abre tipo de oferta, compra por loja (`?loja=amazon`) e atalhos (maiores descontos, mais bem avaliados, menor preço).
- `comunidade.js` + `comum.js` > `COMUNIDADE`: popup do grupo de WhatsApp da Gey, 4 s depois de entrar no site (QR no computador, botão no celular). Quem fecha não vê de novo por 3 dias; quem entra no grupo não vê mais; o link do rodapé abre sempre. Se o link do grupo mudar, troque em `COMUNIDADE.link` e no rodapé do `index.html`, e gere o QR de novo: `pip install segno` e `python3 -c "import segno; segno.make('NOVO_LINK', error='h').save('img/comunidade-qr.svg', scale=10, border=0, dark='#2E1A1C', light=None)"`.
- `comum.js` > `CAMPANHA`: nome, tag, textos, imagem e data final do especial sazonal. Para a próxima campanha, é só trocar ali.

- `site/`: só redirecionamentos dos endereços antigos (site/ → /, site/admin.html → /acesso/painel/).
- `CNAME`: domínio genally.com.br do GitHub Pages. Não apague.

Sem `config.js` preenchido, tudo roda em modo demonstração com produtos de exemplo.
Backend: `supabase/README.md`.

Para testar localmente: `python3 -m http.server` na raiz do repositório e abra http://localhost:8000/ (vitrine) e http://localhost:8000/acesso/painel/ (painel)

## Versão dos arquivos (cache)

Todos os imports de JS e os links de CSS/JS levam `?v=<versão>`, para o navegador nunca misturar
arquivo novo com antigo depois de uma atualização. Depois de mudar qualquer JS, CSS ou HTML do site, rode:

    python3 ferramentas/versionar.py

A versão é um hash do conteúdo: muda sozinha quando algo muda, e rodar de novo sem mudanças não altera nada.

## Botão “Mandar pra Genally” (bookmarklet) e fila de aprovação

- `coletor.js` roda na página do produto que a Gey abriu (Mercado Livre, Amazon, Shopee ou TikTok Shop), lê título, preço, preço antes, avaliações, fotos e trilha de categorias e abre o painel com `#coletar=...`.
- O painel guarda na **fila** (tabela `fila`; sem a tabela, fica no navegador) e a Gey aprova um por um em “Esperando aprovação”, com o link do botão editável.
- **Link de afiliado automático**: em “seus códigos de afiliado” a Gey salva o ID de rastreamento da Amazon (`tag`) e os códigos do Mercado Livre (`matt_word`/`matt_tool`, lidos de um link dela). O painel monta o link de afiliado sozinho (tabela `ajustes`). Shopee e TikTok: colar o link de afiliado.
- O favorito é montado pelo painel a partir de `coletor.js` (botão “botão Mandar pra Genally”).

## Métricas e Dash

- A vitrine registra três tipos de evento na tabela `eventos` (via `metricas.js`): **visita** (página aberta), **produto** (abriu o detalhe) e **clique** (foi para a loja, com qual loja e qual produto).
- Nada pessoal é guardado: só um código aleatório por navegador (para contar pessoas diferentes) e a origem da visita (`?utm_source=`/`?origem=` no link, app onde abriu ou site anterior).
- Visitas da Gey logada no painel, no mesmo navegador, não entram na conta.
- O painel mostra os números de hoje e da semana no topo; o botão **Dash** abre `acesso/painel/dash/` com hoje / semana / mês, gráficos por dia (7, 30 ou 90 dias), produtos mais clicados, cliques por loja e origem das visitas.
- Para ligar: rodar uma vez `supabase/migrations/20261212000000_metricas.sql` (já incluído no `SETUP-COMPLETO.sql`). Só a admin consegue ler os eventos e chamar `painel_dash`.
- Links com origem: `genally.com.br/?origem=instagram`, `?origem=whatsapp`, `?origem=tiktok`.
