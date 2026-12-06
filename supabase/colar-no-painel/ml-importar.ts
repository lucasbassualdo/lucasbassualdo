// Arquivo único para colar no editor do Supabase (gerado de functions/ml-importar/index.ts + functions/_shared/ml.ts)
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

export function extrairIds(url: string): Ids | null {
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

export function ehLinkMercadoLivre(url: string): boolean {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return /(^|\.)mercadoli(vre|bre)\.com(\.br)?$/.test(h) || /(^|\.)meli\.la$/.test(h);
  } catch {
    return false;
  }
}

// Links de afiliado (mercadolivre.com/sec/..., meli.la/...) redirecionam até a página do produto.
export async function resolverLink(url: string): Promise<Ids> {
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

export type ProdutoML = {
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

export async function buscarPrecoAtual(itemId: string) {
  const item = await mlGet(`/items/${itemId}`);
  const promo = await precoPromocional(itemId);
  return {
    preco: promo?.preco ?? item.price ?? null,
    preco_original: promo?.original ?? item.original_price ?? null,
    disponivel: item.status === "active",
  };
}

export async function buscarProduto(url: string): Promise<ProdutoML> {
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

// ---- função ----
// Recebe { url } (link de afiliado do Mercado Livre) e devolve os dados do produto.
// Só quem está na tabela admins pode chamar.

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
  "access-control-allow-methods": "POST, OPTIONS",
};

function resposta(corpo: unknown, status = 200) {
  return new Response(JSON.stringify(corpo), { status, headers: { ...cors, "content-type": "application/json" } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return resposta({ erro: "Use POST" }, 405);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: admin, error: erroAdmin } = await sb.rpc("eh_admin");
  if (erroAdmin || !admin) return resposta({ erro: "Faça login com uma conta autorizada." }, 403);

  let url = "";
  try {
    ({ url } = await req.json());
  } catch {
    return resposta({ erro: "Envie { url }." }, 400);
  }
  url = String(url ?? "").trim();
  if (!ehLinkMercadoLivre(url)) return resposta({ erro: "Esse link não é do Mercado Livre." }, 400);

  try {
    const produto = await buscarProduto(url);
    return resposta({ produto });
  } catch (e) {
    return resposta({ erro: e instanceof Error ? e.message : String(e) }, 502);
  }
});
