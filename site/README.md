# Achadinhos da Gey (site)

- `index.html`: vitrine pública com cara de e-commerce: banners, especial de Natal & Ano Novo, categorias, promo do dia (com contagem regressiva), promo da semana, maiores descontos, achadinhos e busca com filtros. A URL guarda o filtro, então dá pra divulgar links como `?cat=Beleza`, `?tipo=dia`, `?tag=natal` ou `?q=air fryer`.
- `admin.html`: painel da Gey. Chat que monta o anúncio a partir do link do Mercado Livre (+ print, foto ou áudio), pergunta tipo, categoria, especial de Natal e outros canais, e publica. Também gerencia as categorias do menu.
- `img/`: banners e imagens das categorias (geradas no Magnific).
- `comum.js` > `CAMPANHA`: nome, tag, textos, imagem e data final do especial sazonal. Para a próxima campanha, é só trocar ali.

Sem `config.js` preenchido, tudo roda em modo demonstração com produtos de exemplo.
Backend: `supabase/README.md`.

Para testar localmente: `python3 -m http.server` dentro de `site/` e abra http://localhost:8000/

## Versão dos arquivos (cache)

Todos os imports de JS e os links de CSS/JS levam `?v=<versão>`, para o navegador nunca misturar
arquivo novo com antigo depois de uma atualização. Depois de mudar qualquer arquivo de `site/`, rode:

    python3 ferramentas/versionar.py

A versão é um hash do conteúdo: muda sozinha quando algo muda, e rodar de novo sem mudanças não altera nada.
