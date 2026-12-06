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

// Assistente do painel: lê o link do Mercado Livre, os prints/fotos e o texto da Gey e monta o anúncio.
// modo "criar": { modo, link, imagens: [url], texto }
// modo "ajustar": { modo, rascunho, pedido }
// Secrets: ANTHROPIC_API_KEY (obrigatório). ML_CLIENT_ID / ML_CLIENT_SECRET (opcionais, melhoram os dados).

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
  "access-control-allow-methods": "POST, OPTIONS",
};
const resposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...cors, "content-type": "application/json" } });

const MODELO = "claude-opus-5-5";

const SISTEMA = `Você é o assistente do painel da Gey, que divulga ofertas (links de afiliado) numa vitrine de achadinhos.
Sua tarefa é montar um anúncio a partir do link do Mercado Livre, das imagens (prints do anúncio ou fotos do produto) e do texto que ela mandar.
Você não consegue abrir o link: os dados vêm do print, das fotos e do texto (e dos "dados do Mercado Livre", quando vierem).

Regras:
- Responda sempre chamando a ferramenta "anuncio". Nunca responda só com texto.
- Nunca invente dados. Preço, preço anterior, nota e número de avaliações só entram se aparecerem nas imagens, no texto da Gey ou nos dados do Mercado Livre; caso contrário use null e cite o campo em "faltando".
- Se houver "dados do Mercado Livre", eles são a fonte mais confiável para preço, avaliações e categoria. As imagens e o texto da Gey servem para completar o que faltar.
- Preços em reais, como número (ex.: 1299.9).
- Título: claro e curto (até ~70 caracteres), sem CAIXA ALTA, sem emojis, com o que o produto é e a característica principal.
- Descrição: 2 a 4 frases simples, em português do Brasil, dizendo o que é e por que vale a pena. Sem exageros e sem promessas que o anúncio não faz.
- Categoria: a mensagem sempre traz a lista "Categorias da vitrine". Escolha exatamente uma delas, escrita igual à lista. Nunca crie categoria nova; se nenhuma servir, use null e cite "categoria" em "faltando".
- Tags: 3 a 6 palavras-chave em minúsculas que alguém digitaria na busca. Se for um bom presente ou item para as festas de fim de ano, inclua a tag "natal".
- imagens_produto: índices (começando em 0) das imagens enviadas que são FOTOS DO PRODUTO. Prints da página inteira, com textos e botões, não contam.
- mensagem: uma frase curta e simpática para a Gey dizendo o que você encontrou e, se faltar algo, o que ela precisa mandar.`;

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
      faltando: { type: "array", items: { type: "string" } },
      mensagem: { type: "string" },
    },
    required: [
      "titulo", "descricao", "preco", "preco_original", "avaliacao_media", "avaliacao_total",
      "categoria", "tags", "imagens_produto", "faltando", "mensagem",
    ],
    additionalProperties: false,
  },
} as const;

type Campos = {
  titulo: string | null; descricao: string | null; preco: number | null; preco_original: number | null;
  avaliacao_media: number | null; avaliacao_total: number | null; categoria: string | null;
  tags: string[]; imagens_produto: number[]; faltando: string[]; mensagem: string;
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
  return x as Campos;
}

async function perguntarAoClaude(conteudo: Anthropic.Beta.Messages.BetaContentBlockParam[]): Promise<Campos> {
  const client = new Anthropic();
  let resp;
  try {
    resp = await client.beta.messages.create({
      model: MODELO,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium" },
      system: SISTEMA,
      tools: [FERRAMENTA],
      tool_choice: { type: "auto" },
      messages: [{ role: "user", content: conteudo }],
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error("A chave da IA (ANTHROPIC_API_KEY) não está configurada ou é inválida.");
    if (e instanceof Anthropic.RateLimitError) throw new Error("A IA está ocupada agora. Tente de novo em instantes.");
    if (e instanceof Anthropic.BadRequestError) throw new Error("A IA não conseguiu ler esse conteúdo (talvez uma imagem inválida).");
    if (e instanceof Anthropic.APIError) throw new Error(`A IA respondeu com erro ${e.status}.`);
    throw e;
  }
  if (resp.stop_reason === "refusal") throw new Error("A IA não quis processar esse conteúdo.");
  if (resp.stop_reason === "max_tokens") throw new Error("A resposta da IA ficou incompleta. Tente de novo.");
  const bloco = resp.content.find((b) => b.type === "tool_use" && b.name === "anuncio");
  const campos = bloco && bloco.type === "tool_use" ? validar(bloco.input) : null;
  if (!campos) throw new Error("A IA não devolveu o anúncio. Tente de novo.");
  return campos;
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
            `imagens_produto deve ser uma lista vazia. Em "mensagem", confirme o que mudou.`,
        },
      ]);
      campos.categoria = categoriaDaLista(campos.categoria, categorias) ?? categoriaDaLista(atual.categoria, categorias);
      return resposta({ campos });
    }

    const link = String(corpo.link ?? "").trim();
    if (!ehLinkMercadoLivre(link)) return resposta({ erro: "Esse link não é do Mercado Livre." }, 400);
    // Fotos chegam como URL pública do Storage ou embutidas (data:image/...;base64) quando o Storage não está pronto.
    const DATA_RE = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/;
    const imagens: string[] = (Array.isArray(corpo.imagens) ? corpo.imagens : [])
      .filter((u: unknown) => typeof u === "string" && (/^https:\/\//.test(u) || (DATA_RE.test(u) && u.length < 6_000_000)))
      .slice(0, 6);

    let ml: ProdutoML | null = null;
    try {
      ml = await buscarProduto(link);
    } catch (e) {
      console.warn("ML indisponível:", String(e));
    }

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
          `Link do Mercado Livre: ${link}\n` +
          `Imagens enviadas: ${imagens.length}\n` +
          `Dados do Mercado Livre: ${ml ? JSON.stringify({ ...ml, fotos: `${ml.fotos.length} fotos` }) : "indisponíveis"}\n` +
          `Categorias da vitrine (escolha exatamente uma destas): ${categorias.join(", ") || "nenhuma ainda"}\n` +
          `Texto da Gey: ${String(corpo.texto ?? "").slice(0, 2000) || "(nenhum)"}`,
      },
    ];
    if (!imagens.length && !ml && !String(corpo.texto ?? "").trim()) {
      return resposta({ erro: "Só com o link eu não consigo: me manda o print do anúncio, ou uma foto com o nome e o preço." }, 422);
    }

    const campos = await perguntarAoClaude(conteudo);
    campos.categoria = categoriaDaLista(campos.categoria, categorias) ?? categoriaDaLista(ml?.categoria, categorias);
    if (!campos.categoria && !campos.faltando.includes("categoria")) campos.faltando.push("categoria");
    const fotosProduto = campos.imagens_produto.filter((i) => i >= 0 && i < imagens.length).map((i) => imagens[i]);
    const fotos = [...(ml?.fotos ?? []), ...fotosProduto];
    if (!fotos.length) fotos.push(...imagens); // só prints: usa o print até ela mandar uma foto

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
      fonte: ml ? "mercado_livre+ia" : "ia",
    });
  } catch (e) {
    return resposta({ erro: e instanceof Error ? e.message : String(e) }, 502);
  }
});
