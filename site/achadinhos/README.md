# Achadinhos da Gey

- `index.html`: vitrine pública (busca, categorias, tags, filtro por loja e tipo; a URL guarda os filtros, então dá pra compartilhar "?cat=Casa e Cozinha" ou "?q=air fryer").
- `admin.html`: painel da Gey. Cola o link do Mercado Livre → o sistema puxa título, fotos, preço, descrição e avaliações → ela escolhe o tipo, responde se tem em outras lojas e publica.

Sem `config.js` preenchido, tudo roda em modo demonstração com produtos de exemplo.
Configuração do backend: `supabase/README.md`.

Para testar localmente: `python3 -m http.server` dentro de `site/` e abra http://localhost:8000/achadinhos/
