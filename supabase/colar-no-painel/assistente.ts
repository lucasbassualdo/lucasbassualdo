// Arquivo único para colar no editor do Supabase (gerado de functions/assistente/index.ts + functions/_shared/ml.ts)
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "jsr:@supabase/supabase-js@2";

// Leitura de produtos pela API oficial do Mercado Livre.
// Credenciais do app (opcionais, mas recomendadas): ML_CLIENT_ID e ML_CLIENT_SECRET nos secrets do Supabase.

const API = "https://api.mercadolibre.com";

let tokenCache: { token: string; expira: number } | null = null;

async function tokenDoApp(): Promise<string | null> {
  const id = Deno.env.get("ML_CLIENT_ID");
  const secret = Deno.env.get("ML_CLIENT_SECRET");
  if (!id || !secret) return null;
  if (tokenCache && tokenCache.expira > Date.now()) return tokenCache.token;

  const r = await fetch(`${API}/oauth/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: id, client_secret: secret }),
  });
  if (!r.ok) {
    console.error("token ML falhou", r.status, await r.text());
    return null;
  }
  const j = await r.json();
  tokenCache = { token: j.access_token, expira: Date.now() + (Number(j.expires_in ?? 21600) - 300) * 1000 };
  return tokenCache.token;
}

async function mlGet(caminho: string): Promise<any> {
  const token = await tokenDoApp();
  const headers: Record<string, string> = { accept: "application/json" };
  if (token) headers.authorization = `Bearer ${token}`;
  const r = await fetch(API + caminho, { headers });
  if (!r.ok) throw new Error(`Mercado Livre respondeu ${r.status} em ${caminho}`);
  return r.json();
}

async function talvez<T>(p: Promise<T>): Promise<T | null> {
  try {
    return await p;
  } catch (e) {
    console.warn(String(e));
    return null;
  }
}

type Ids = { itemId?: string; produtoId?: string };

function extrairIds(url: string): Ids | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const wid = u.searchParams.get("wid") ?? u.searchParams.get("item_id");
  if (wid && /^MLB\d+$/i.test(wid)) return { itemId: wid.toUpperCase() };

  const produto = u.pathname.match(/\/p\/(MLB\d+)/i);
  if (produto) return { produtoId: produto[1].toUpperCase() };

  const item = (u.pathname + u.hash).match(/MLB-?(\d{6,})/i);
  if (item) return { itemId: `MLB${item[1]}` };
  return null;
}

function ehLinkMercadoLivre(url: string): boolean {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return /(^|\.)mercadoli(vre|bre)\.com(\.br)?$/.test(h) || /(^|\.)meli\.la$/.test(h);
  } catch {
    return false;
  }
}

// Links de afiliado (mercadolivre.com/sec/..., meli.la/...) redirecionam até a página do produto.
async function resolverLink(url: string): Promise<Ids> {
  let atual = url;
  for (let i = 0; i < 8; i++) {
    const ids = extrairIds(atual);
    if (ids) return ids;

    const r = await fetch(atual, {
      redirect: "manual",
      headers: { "user-agent": "Mozilla/5.0 (compatible; VitrineAchadinhos/1.0)" },
    });
    const destino = r.headers.get("location");
    if (destino) {
      atual = new URL(destino, atual).toString();
      continue;
    }
    // Algumas páginas de afiliado não redirecionam: procura o produto no HTML
    const html = await r.text();
    const p = html.match(/\/p\/(MLB\d{6,})/i);
    const wid = html.match(/[?&]wid=(MLB\d{6,})/i);
    if (wid) return { itemId: wid[1].toUpperCase() };
    if (p) return { produtoId: p[1].toUpperCase() };
    const item = html.match(/MLB-?(\d{8,})/i);
    if (item) return { itemId: `MLB${item[1]}` };
    break;
  }
  throw new Error("Não encontrei o produto nesse link. Abra o link no navegador e confira se ele leva a um anúncio do Mercado Livre.");
}

// Segue os redirecionamentos de um link (afiliado meli.la, /sec/...) só pelos cabeçalhos, sem ler a página,
// e devolve o endereço do anúncio. Se o Mercado Livre mandar para a tela de verificação, usa o destino
// que ela traz no parâmetro "go" (é o próprio anúncio).
async function enderecoFinal(url: string): Promise<string> {
  let atual = url;
  for (let i = 0; i < 8; i++) {
    try {
      const u = new URL(atual);
      const go = u.searchParams.get("go");
      if (/account-verification/.test(u.pathname) && go && ehLinkMercadoLivre(go)) return go;
      if (extrairIds(atual)) return atual;
      const r = await fetch(atual, { method: "GET", redirect: "manual" });
      await r.body?.cancel();
      const destino = r.headers.get("location");
      if (!destino) return atual;
      atual = new URL(destino, atual).toString();
    } catch {
      return atual;
    }
  }
  return atual;
}

type ProdutoML = {
  ml_item_id: string | null;
  titulo: string;
  descricao: string | null;
  preco: number | null;
  preco_original: number | null;
  fotos: string[];
  avaliacao_media: number | null;
  avaliacao_total: number | null;
  categoria: string | null;
  tags: string[];
  disponivel: boolean;
};

function fotoGrande(url: string): string {
  return url.replace(/^http:/, "https:").replace(/-[A-Z]\.(jpg|webp|png)$/i, "-O.$1");
}

async function precoPromocional(itemId: string) {
  const sp = await talvez(mlGet(`/items/${itemId}/sale_price?context=channel_marketplace`));
  if (sp && typeof sp.amount === "number") {
    return { preco: sp.amount, original: typeof sp.regular_amount === "number" ? sp.regular_amount : null };
  }
  return null;
}

async function buscarPrecoAtual(itemId: string) {
  const item = await mlGet(`/items/${itemId}`);
  const promo = await precoPromocional(itemId);
  return {
    preco: promo?.preco ?? item.price ?? null,
    preco_original: promo?.original ?? item.original_price ?? null,
    disponivel: item.status === "active",
  };
}

async function buscarProduto(url: string): Promise<ProdutoML> {
  const ids = await resolverLink(url);

  let itemId = ids.itemId ?? null;
  let catalogo: any = null;
  if (!itemId && ids.produtoId) {
    catalogo = await mlGet(`/products/${ids.produtoId}`);
    itemId = catalogo?.buy_box_winner?.item_id ?? null;
  }

  const item = itemId ? await talvez(mlGet(`/items/${itemId}`)) : null;
  if (!item && !catalogo) throw new Error("O Mercado Livre não devolveu dados desse produto.");

  const [promo, desc, reviews] = await Promise.all([
    itemId ? precoPromocional(itemId) : Promise.resolve(null),
    itemId ? talvez(mlGet(`/items/${itemId}/description`)) : Promise.resolve(null),
    itemId ? talvez(mlGet(`/reviews/item/${itemId}`)) : Promise.resolve(null),
  ]);

  const categoriaId = item?.category_id ?? catalogo?.category_id ?? null;
  const categoria = categoriaId ? await talvez(mlGet(`/categories/${categoriaId}`)) : null;
  const caminho: string[] = (categoria?.path_from_root ?? []).map((c: any) => c.name);

  const fotos: string[] = (item?.pictures ?? catalogo?.pictures ?? [])
    .map((f: any) => f.secure_url ?? f.url)
    .filter(Boolean)
    .map(fotoGrande)
    .slice(0, 8);

  const atributos: any[] = item?.attributes ?? catalogo?.attributes ?? [];
  const marca = atributos.find((a) => a.id === "BRAND")?.value_name ?? null;

  const tags = [...new Set([...caminho.slice(1), marca].filter(Boolean).map((t: string) => t.toLowerCase()))];

  const descricao =
    desc?.plain_text?.trim() || catalogo?.short_description?.content?.trim() || null;

  const preco = promo?.preco ?? item?.price ?? catalogo?.buy_box_winner?.price ?? null;
  const original = promo?.original ?? item?.original_price ?? catalogo?.buy_box_winner?.original_price ?? null;

  return {
    ml_item_id: itemId,
    titulo: item?.title ?? catalogo?.name,
    descricao,
    preco,
    preco_original: original && preco && original > preco ? original : null,
    fotos,
    avaliacao_media: reviews?.rating_average ? Number(reviews.rating_average) : null,
    avaliacao_total: reviews?.paging?.total ?? null,
    categoria: caminho[0] ?? null,
    tags,
    disponivel: item ? item.status === "active" : true,
  };
}

// Assistente do painel: lê o link do produto (Mercado Livre, Amazon, Shopee ou TikTok Shop), os prints/fotos e o texto da Gey e monta o anúncio.
// modo "criar": { modo, link, imagens: [url], texto }
// modo "ajustar": { modo, rascunho, pedido }
// modo "gerenciar": { modo, pedido, produtos: [resumo], imagens: n }  -> pedidos sobre anúncios publicados
// Secrets: ANTHROPIC_API_KEY (obrigatório). ML_CLIENT_ID / ML_CLIENT_SECRET (opcionais, melhoram os dados).
// Sem a API do Mercado Livre, o Claude abre o link com as ferramentas web_fetch/web_search dele.

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
  "access-control-allow-methods": "POST, OPTIONS",
};
const resposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...cors, "content-type": "application/json" } });

const MODELO = "claude-opus-5-5";

const SISTEMA = `Você é o assistente do painel da Gey, que divulga ofertas (links de afiliado) numa vitrine de achadinhos.
Sua tarefa é montar um anúncio a partir do link do produto (de uma destas lojas: Mercado Livre, Amazon, Shopee ou TikTok Shop; a mensagem diz qual), das imagens (prints do anúncio ou fotos do produto) e do texto que ela mandar.

De onde vêm os dados:
- O link serve sempre para o botão de compra da loja dele. Quando a Gey mandou print, foto ou texto, ESSA é a fonte: monte o anúncio por eles e não tente abrir o link.
- Só quando ela mandou apenas o link, e as ferramentas web_fetch e web_search estiverem disponíveis, abra o anúncio com web_fetch (o endereço final do anúncio, se vier; senão o link dela) e leia título, preço atual, preço anterior (riscado), nota, número de avaliações, descrição e as fotos do produto.
- Se a página não abrir (erro, bloqueio ou tela de verificação/login), tente UMA busca com web_search usando o nome do produto que aparece no endereço (ou o código do produto, como MLB ou ASIN) para descobrir o título. Preço vindo de busca pode estar desatualizado: não use; deixe preco null e cite "preço" em "faltando".
- fotos_link: endereços completos (https) das fotos do produto que aparecem na página do anúncio (ex.: http2.mlstatic.com no Mercado Livre, m.media-amazon.com na Amazon, susercontent.com na Shopee, tiktokcdn na TikTok), da principal para as outras, no máximo 8. Nunca monte nem adivinhe endereços. Se não leu a página, lista vazia.
- lido_do_link: true só se você conseguiu ler a página do anúncio.

Regras:
- Responda sempre chamando a ferramenta "anuncio". Nunca responda só com texto.
- Nunca invente dados. Preço, preço anterior, nota e número de avaliações só entram se aparecerem na página do anúncio, nas imagens, no texto da Gey ou nos dados do Mercado Livre; caso contrário use null e cite o campo em "faltando".
- Avaliações: nota e quantidade da própria loja do link.
- Se houver "dados do Mercado Livre", eles são a fonte mais confiável para preço, avaliações e categoria. As imagens e o texto da Gey servem para completar o que faltar.
- Preços em reais, como número (ex.: 1299.9).
- Título: claro e curto (até ~70 caracteres), sem CAIXA ALTA, sem emojis, com o que o produto é e a característica principal.
- Descrição: 2 a 4 frases simples, em português do Brasil, dizendo o que é e por que vale a pena. Sem exageros e sem promessas que o anúncio não faz.
- Categoria: a mensagem sempre traz a lista "Categorias da vitrine". Escolha exatamente uma delas, escrita igual à lista. Nunca crie categoria nova; se nenhuma servir, use null e cite "categoria" em "faltando".
- Tags: 3 a 6 palavras-chave em minúsculas que alguém digitaria na busca. Se for um bom presente ou item para as festas de fim de ano, inclua a tag "natal".
- Prints servem para tirar as INFORMAÇÕES do produto (nome, preço, preço antes, avaliações, características). Eles não viram foto do anúncio.
- imagens_produto: índices (começando em 0) das imagens enviadas que servem como FOTO DO PRODUTO na vitrine: foto do produto, ou print recortado em que o produto ocupa quase tudo, sem textos, preços, botões ou barras do app. Print da página do anúncio (cheio de informações) nunca entra aqui. Na dúvida, não inclua.
- mensagem: uma frase curta e simpática dizendo o que você montou e de onde (ex.: "Montei o anúncio pelo seu print ✦" ou "Abri o anúncio e montei tudo ✦").
  Seja coerente com o que aconteceu: não peça nada (o painel pergunta o que faltar, um item por vez), não repita a lista do que falta,
  não explique limitações e nunca diga que não conseguiu abrir ou ler o link quando ela mandou print, foto ou texto: ela já sabe que o link é só para o botão.`;

const FERRAMENTA = {
  name: "anuncio",
  description: "Devolve os campos do anúncio montado para a vitrine.",
  strict: true,
  input_schema: {
    type: "object",
    properties: {
      titulo: { type: ["string", "null"] },
      descricao: { type: ["string", "null"] },
      preco: { type: ["number", "null"] },
      preco_original: { type: ["number", "null"] },
      avaliacao_media: { type: ["number", "null"] },
      avaliacao_total: { type: ["integer", "null"] },
      categoria: { type: ["string", "null"] },
      tags: { type: "array", items: { type: "string" } },
      imagens_produto: { type: "array", items: { type: "integer" } },
      fotos_link: { type: "array", items: { type: "string" } },
      lido_do_link: { type: "boolean" },
      faltando: { type: "array", items: { type: "string" } },
      mensagem: { type: "string" },
    },
    required: [
      "titulo", "descricao", "preco", "preco_original", "avaliacao_media", "avaliacao_total",
      "categoria", "tags", "imagens_produto", "fotos_link", "lido_do_link", "faltando", "mensagem",
    ],
    additionalProperties: false,
  },
} as const;

type Campos = {
  titulo: string | null; descricao: string | null; preco: number | null; preco_original: number | null;
  avaliacao_media: number | null; avaliacao_total: number | null; categoria: string | null;
  tags: string[]; imagens_produto: number[]; fotos_link: string[]; lido_do_link: boolean; faltando: string[]; mensagem: string;
};

const normal = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

// Garante que a categoria é uma da tabela (aceita diferença de acento/maiúscula e nome parcial).
function categoriaDaLista(nome: string | null | undefined, lista: string[]): string | null {
  if (!nome) return null;
  if (!lista.length) return nome;
  const n = normal(nome);
  return lista.find((c) => normal(c) === n) ??
    lista.find((c) => n.includes(normal(c)) || normal(c).includes(n)) ??
    null;
}

function validar(x: any): Campos | null {
  if (!x || typeof x !== "object" || typeof x.mensagem !== "string" || !Array.isArray(x.tags)) return null;
  if (!Array.isArray(x.fotos_link)) x.fotos_link = [];
  if (!Array.isArray(x.imagens_produto)) x.imagens_produto = [];
  if (!Array.isArray(x.faltando)) x.faltando = [];
  x.lido_do_link = x.lido_do_link === true;
  return x as Campos;
}

// Ferramentas do próprio Claude para abrir o link do anúncio (rodam nos servidores da Anthropic).
// Sites das lojas que o Claude pode abrir (subdomínios incluídos).
const DOMINIOS_LOJAS = [
  "mercadolivre.com.br", "mercadolivre.com", "mercadolibre.com", "meli.la", "mlstatic.com",
  "amazon.com.br", "amazon.com", "amzn.to", "a.co", "media-amazon.com",
  "shopee.com.br", "shp.ee", "susercontent.com",
  "tiktok.com",
];
// Hosts aceitos para as fotos lidas da página.
const FOTO_LOJA = /^https:\/\/([\w-]+\.)*(mlstatic\.com|media-amazon\.com|ssl-images-amazon\.com|susercontent\.com|shopee\.com\.br|tiktokcdn(-us)?\.com|ibyteimg\.com)\/\S+$/i;
const NOME_LOJA: Record<string, string> = { ml: "Mercado Livre", amazon: "Amazon", shopee: "Shopee", tiktok: "TikTok Shop" };
function lojaDoLink(url: string): string | null {
  let h = "";
  try { h = new URL(url).hostname.toLowerCase(); } catch { return null; }
  if (ehLinkMercadoLivre(url)) return "ml";
  if (/(^|\.)(amazon\.com(\.br)?|amzn\.to|a\.co)$/.test(h)) return "amazon";
  if (/(^|\.)(shopee\.com\.br|shp\.ee)$/.test(h)) return "shopee";
  if (/(^|\.)tiktok\.com$/.test(h)) return "tiktok";
  return null;
}
const FERRAMENTAS_WEB = [
  { type: "web_fetch_20260318", name: "web_fetch", max_uses: 3, allowed_domains: DOMINIOS_LOJAS, max_content_tokens: 60000 },
  { type: "web_search_20260318", name: "web_search", max_uses: 2 },
];

async function perguntarAoClaude(conteudo: Anthropic.Beta.Messages.BetaContentBlockParam[], web = false): Promise<Campos> {
  const campos = validar(await chamarFerramenta(conteudo, SISTEMA, FERRAMENTA, web ? FERRAMENTAS_WEB : []));
  if (!campos) throw new Error("A IA não devolveu o anúncio. Tente de novo.");
  return campos;
}

// Chama o Claude obrigando a resposta a vir pela ferramenta indicada; devolve o input dela.
async function chamarFerramenta(
  conteudo: Anthropic.Beta.Messages.BetaContentBlockParam[],
  sistema: string,
  ferramenta: { name: string } & Record<string, unknown>,
  extras: Record<string, unknown>[] = [],
): Promise<unknown> {
  const client = new Anthropic();
  const tools = [...extras, ferramenta] as unknown as Anthropic.Beta.Messages.BetaToolUnion[];
  const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [{ role: "user", content: conteudo }];
  let resp;
  try {
    // Com as ferramentas web o servidor pode pausar a resposta (pause_turn): devolve e deixa continuar.
    for (let volta = 0; volta < 4; volta++) {
      resp = await client.beta.messages.create({
        model: MODELO,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium" },
        system: sistema,
        tools,
        tool_choice: { type: "auto" },
        messages,
      });
      if (resp.stop_reason !== "pause_turn") break;
      messages.push({ role: "assistant", content: resp.content as Anthropic.Beta.Messages.BetaContentBlockParam[] });
    }
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error("A chave da IA (ANTHROPIC_API_KEY) não está configurada ou é inválida.");
    if (e instanceof Anthropic.RateLimitError) throw new Error("A IA está ocupada agora. Tente de novo em instantes.");
    if (e instanceof Anthropic.BadRequestError) throw new Error("A IA não conseguiu ler esse conteúdo (talvez uma imagem inválida).");
    if (e instanceof Anthropic.APIError) throw new Error(`A IA respondeu com erro ${e.status}.`);
    throw e;
  }
  if (!resp) throw new Error("A IA não respondeu. Tente de novo.");
  if (resp.stop_reason === "refusal") throw new Error("A IA não quis processar esse conteúdo.");
  if (resp.stop_reason === "max_tokens") throw new Error("A resposta da IA ficou incompleta. Tente de novo.");
  const bloco = resp.content.find((b) => b.type === "tool_use" && b.name === ferramenta.name);
  if (!bloco || bloco.type !== "tool_use") throw new Error("A IA não respondeu no formato esperado. Tente de novo.");
  return bloco.input;
}

// ---------- modo "gerenciar": pedidos sobre anúncios já publicados ----------
const SISTEMA_GESTAO = `Você é o assistente do painel da Gey, que publica ofertas (links de afiliado) numa vitrine.
Ela vai pedir mudanças em anúncios que JÁ ESTÃO publicados. Você recebe a lista de anúncios (com id) e o pedido.
Responda sempre chamando a ferramenta "gestao". Nunca responda só com texto.

Ações:
- editar: mudar título, descrição, preço, preço antes (preco_original), categoria, tipo (dia = promo do dia, semana = promo da semana, achadinho), especial de Natal (natal true/false), tags, links de compra de Mercado Livre/Amazon/Shopee/TikTok Shop (link_ml, link_amazon, link_shopee, link_tiktok; ou remover esses botões, sem deixar o anúncio sem nenhum), fotos (quando ela anexar imagens: "adicionar", "substituir" todas ou "capa" para a nova virar a primeira).
- pausar (tirar da vitrine sem apagar), reativar (voltar pra vitrine), renovar (renovar o prazo de promo vencida), excluir (apagar de vez).
- listar: mostrar anúncios que combinam com o pedido (ex.: "quais estão pausados", "lista as promos do dia"). Ponha os ids em produto_ids.
- abrir_formulario: quando ela quer editar algo que não dá para dizer em uma frase, ou pede "abre o anúncio X".
- novo_anuncio: quando o texto é, na verdade, a descrição de um produto novo para cadastrar.
- nenhuma: quando não dá para entender; explique em "mensagem" o que você pode fazer.

Regras:
- produto_ids só com ids da lista recebida. Identifique o produto pelo nome, mesmo que ela escreva parcial ou com erros.
- Se o pedido servir para mais de um anúncio e ela não disse "todos", ponha os candidatos em produto_ids e varios = false; o painel pergunta qual. Se ela pediu claramente vários ("todos os de Natal"), varios = true.
- Se não achar o anúncio, produto_ids vazio e escreva em "pergunta" uma pergunta curta.
- Em "alteracoes", preencha só o que ela pediu para mudar; o resto fica null ou lista vazia. Nunca invente valores.
- Preços em reais como número (79,90 → 79.9).
- Categoria: use exatamente uma das "categorias da vitrine". Se ela pedir uma categoria que não existe, ou pedir para criar, ponha o nome em criar_categoria (e categoria null).
- Links: só copie links que ela escreveu.
- "mensagem": frase curta em português do Brasil confirmando o que você entendeu.`;

const NULO_TXT = { type: ["string", "null"] } as const;
const NULO_NUM = { type: ["number", "null"] } as const;
const FERRAMENTA_GESTAO = {
  name: "gestao",
  description: "Devolve a ação a aplicar nos anúncios publicados.",
  strict: true,
  input_schema: {
    type: "object",
    properties: {
      acao: { type: "string", enum: ["editar", "pausar", "reativar", "excluir", "renovar", "listar", "abrir_formulario", "novo_anuncio", "nenhuma"] },
      produto_ids: { type: "array", items: { type: "string" } },
      varios: { type: "boolean" },
      alteracoes: {
        type: "object",
        properties: {
          titulo: NULO_TXT, descricao: NULO_TXT, preco: NULO_NUM, preco_original: NULO_NUM,
          categoria: NULO_TXT, criar_categoria: NULO_TXT,
          tipo: { anyOf: [{ type: "string", enum: ["dia", "semana", "achadinho"] }, { type: "null" }] },
          natal: { type: ["boolean", "null"] },
          tags_adicionar: { type: "array", items: { type: "string" } },
          tags_remover: { type: "array", items: { type: "string" } },
          link_ml: NULO_TXT, link_amazon: NULO_TXT, link_shopee: NULO_TXT, link_tiktok: NULO_TXT,
          remover_links: { type: "array", items: { type: "string", enum: ["ml", "amazon", "shopee", "tiktok"] } },
          fotos: { anyOf: [{ type: "string", enum: ["adicionar", "substituir", "capa"] }, { type: "null" }] },
        },
        required: [
          "titulo", "descricao", "preco", "preco_original", "categoria", "criar_categoria", "tipo", "natal",
          "tags_adicionar", "tags_remover", "link_ml", "link_amazon", "link_shopee", "link_tiktok", "remover_links", "fotos",
        ],
        additionalProperties: false,
      },
      mensagem: { type: "string" },
      pergunta: NULO_TXT,
    },
    required: ["acao", "produto_ids", "varios", "alteracoes", "mensagem", "pergunta"],
    additionalProperties: false,
  },
} as const;

async function gerenciar(corpo: any, categorias: string[]) {
  const produtos = (Array.isArray(corpo.produtos) ? corpo.produtos : []).slice(0, 300).map((p: any) => ({
    id: String(p.id), titulo: String(p.titulo ?? "").slice(0, 160), preco: p.preco ?? null, preco_original: p.preco_original ?? null,
    categoria: p.categoria ?? null, tipo: p.tipo ?? null, situacao: p.situacao ?? null, natal: !!p.natal,
    lojas: Array.isArray(p.lojas) ? p.lojas : [],
  }));
  const r: any = await chamarFerramenta([{
    type: "text",
    text:
      `Categorias da vitrine: ${categorias.join(", ") || "nenhuma"}\n` +
      `Imagens anexadas pela Gey nesta mensagem: ${Number(corpo.imagens) || 0}\n` +
      `Anúncios publicados (JSON):\n${JSON.stringify(produtos)}\n\n` +
      `Pedido da Gey: "${String(corpo.pedido ?? "").slice(0, 1500)}"`,
  }], SISTEMA_GESTAO, FERRAMENTA_GESTAO);
  if (!r || typeof r !== "object" || typeof r.acao !== "string") throw new Error("A IA não entendeu o pedido. Tente de novo.");
  const ids = new Set(produtos.map((p: any) => p.id));
  r.produto_ids = (r.produto_ids ?? []).filter((id: string) => ids.has(id));
  const a = r.alteracoes ?? {};
  // Categoria: só da tabela; pedido de categoria inexistente vira "criar_categoria".
  if (a.criar_categoria) {
    const existente = categoriaDaLista(a.criar_categoria, categorias);
    if (existente && normal(existente) === normal(a.criar_categoria)) { a.categoria = existente; a.criar_categoria = null; }
    else a.criar_categoria = String(a.criar_categoria).trim().slice(0, 40);
  }
  if (a.categoria) {
    const daLista = categoriaDaLista(a.categoria, categorias);
    if (daLista) a.categoria = daLista;
    else { a.criar_categoria = a.criar_categoria ?? String(a.categoria).trim().slice(0, 40); a.categoria = null; }
  }
  r.alteracoes = a;
  return r;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return resposta({ erro: "Use POST" }, 405);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: admin } = await sb.rpc("eh_admin");
  if (!admin) return resposta({ erro: "Faça login com uma conta autorizada." }, 403);
  if (!Deno.env.get("ANTHROPIC_API_KEY")) return resposta({ erro: "A IA ainda não foi configurada (falta ANTHROPIC_API_KEY)." }, 503);

  let corpo: any;
  try {
    corpo = await req.json();
  } catch {
    return resposta({ erro: "Corpo inválido." }, 400);
  }

  // Categorias da vitrine (tabela editada pela Gey); se não existir, usa as já usadas nos produtos.
  let categorias: string[] = [];
  const { data: tabela } = await sb.from("categorias").select("nome").eq("ativa", true).order("ordem");
  if (tabela?.length) categorias = tabela.map((c: any) => c.nome);
  else {
    const { data: cats } = await sb.from("produtos").select("categoria").not("categoria", "is", null).limit(500);
    categorias = [...new Set((cats ?? []).map((c: any) => c.categoria))].slice(0, 40) as string[];
  }

  try {
    if (corpo.modo === "gerenciar") {
      return resposta({ gestao: await gerenciar(corpo, categorias) });
    }

    if (corpo.modo === "ajustar") {
      const atual = corpo.rascunho ?? {};
      const campos = await perguntarAoClaude([
        {
          type: "text",
          text:
            `Categorias da vitrine (escolha exatamente uma destas): ${categorias.join(", ") || "nenhuma cadastrada"}\n\n` +
            `Este é o anúncio atual (JSON):\n${JSON.stringify({
              titulo: atual.titulo, descricao: atual.descricao, preco: atual.preco, preco_original: atual.preco_original,
              avaliacao_media: atual.avaliacao_media, avaliacao_total: atual.avaliacao_total, categoria: atual.categoria, tags: atual.tags,
            })}\n\nA Gey pediu este ajuste: "${String(corpo.pedido ?? "").slice(0, 1000)}"\n\n` +
            `Devolva o anúncio inteiro com o ajuste aplicado e mantenha igual tudo o que ela não pediu para mudar. ` +
            `imagens_produto e fotos_link devem ser listas vazias e lido_do_link false. Em "mensagem", confirme o que mudou.`,
        },
      ]);
      campos.categoria = categoriaDaLista(campos.categoria, categorias) ?? categoriaDaLista(atual.categoria, categorias);
      return resposta({ campos });
    }

    const link = String(corpo.link ?? "").trim();
    const loja = lojaDoLink(link);
    if (!loja) return resposta({ erro: "Esse link não é do Mercado Livre, da Amazon, da Shopee nem do TikTok Shop." }, 400);
    // Fotos chegam como URL pública do Storage ou embutidas (data:image/...;base64) quando o Storage não está pronto.
    const DATA_RE = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/;
    const imagens: string[] = (Array.isArray(corpo.imagens) ? corpo.imagens : [])
      .filter((u: unknown) => typeof u === "string" && (/^https:\/\//.test(u) || (DATA_RE.test(u) && u.length < 6_000_000)))
      .slice(0, 6);

    // 1) API oficial do Mercado Livre (só responde com credenciais de app; sem elas, segue para a leitura pelo Claude).
    let ml: ProdutoML | null = null;
    try {
      if (loja === "ml" && Deno.env.get("ML_CLIENT_ID")) ml = await buscarProduto(link);
    } catch (e) {
      console.warn("ML indisponível:", String(e));
    }
    // 2) Sem a API, o Claude abre o anúncio com as ferramentas web dele.
    const temMaterial = imagens.length > 0 || Boolean(String(corpo.texto ?? "").trim());
    const lerPeloClaude = !ml && !temMaterial;
    const destino = lerPeloClaude ? await enderecoFinal(link) : link;

    const conteudo: Anthropic.Beta.Messages.BetaContentBlockParam[] = [
      ...imagens.map((url): Anthropic.Beta.Messages.BetaContentBlockParam => {
        const m = url.match(DATA_RE);
        return m
          ? { type: "image", source: { type: "base64", media_type: m[1] as "image/jpeg", data: m[2] } }
          : { type: "image", source: { type: "url", url } };
      }),
      {
        type: "text",
        text:
          `Loja do link: ${NOME_LOJA[loja]}\n` +
          `Link do produto: ${link}\n` +
          (lerPeloClaude && destino !== link ? `Endereço final do anúncio: ${destino}\n` : "") +
          `Imagens enviadas: ${imagens.length}\n` +
          (temMaterial ? "Fonte dos dados: o material que a Gey mandou (não abra o link).\n" : "") +
          (ml ? `Dados do Mercado Livre: ${JSON.stringify({ ...ml, fotos: `${ml.fotos.length} fotos` })}\n` : "") +
          `Categorias da vitrine (escolha exatamente uma destas): ${categorias.join(", ") || "nenhuma ainda"}\n` +
          `Texto da Gey: ${String(corpo.texto ?? "").slice(0, 2000) || "(nenhum)"}`,
      },
    ];
    const campos = await perguntarAoClaude(conteudo, lerPeloClaude);
    const fotosLink = campos.fotos_link
      .filter((u) => typeof u === "string" && FOTO_LOJA.test(u))
      .slice(0, 8);
    // Só o link e nada foi lido: aí sim pede o print.
    if (!temMaterial && !ml && !campos.lido_do_link && !campos.titulo) {
      return resposta({ erro: "Não consegui abrir esse anúncio sozinho: me manda o print do anúncio, ou uma foto com o nome e o preço." }, 422);
    }
    campos.categoria = categoriaDaLista(campos.categoria, categorias) ?? categoriaDaLista(ml?.categoria, categorias);
    if (!campos.categoria && !campos.faltando.includes("categoria")) campos.faltando.push("categoria");
    const fotosProduto = campos.imagens_produto.filter((i) => i >= 0 && i < imagens.length).map((i) => imagens[i]);
    const fotos = [...new Set([...(ml?.fotos ?? []), ...fotosLink, ...fotosProduto])];
    // Prints cheios de informação não viram foto: o painel pergunta se ela tem foto do produto (e só usa o print se ela quiser).
    const prints = imagens.filter((u) => !fotosProduto.includes(u));

    return resposta({
      campos,
      produto: {
        ml_item_id: ml?.ml_item_id ?? null,
        titulo: campos.titulo ?? ml?.titulo ?? null,
        descricao: campos.descricao ?? ml?.descricao ?? null,
        preco: ml?.preco ?? campos.preco,
        preco_original: ml?.preco_original ?? campos.preco_original,
        avaliacao_media: ml?.avaliacao_media ?? campos.avaliacao_media,
        avaliacao_total: ml?.avaliacao_total ?? campos.avaliacao_total,
        categoria: campos.categoria,
        tags: campos.tags.length ? campos.tags : (ml?.tags ?? []),
        fotos,
        disponivel: ml?.disponivel ?? true,
      },
      prints,
      loja,
      fonte: ml ? "mercado_livre+ia" : campos.lido_do_link ? "link+ia" : "ia",
      lido_do_link: Boolean(ml) || campos.lido_do_link,
    });
  } catch (e) {
    return resposta({ erro: e instanceof Error ? e.message : String(e) }, 502);
  }
});
