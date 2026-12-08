// Camada de dados: Supabase quando configurado, senão localStorage com exemplos.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js?v=1c66140411";
import { EXEMPLOS, produtoDeExemploImportado } from "./exemplos.js?v=1c66140411";
import { CATEGORIAS_PADRAO } from "./comum.js?v=1c66140411";

export const modoDemo = !SUPABASE_URL || !SUPABASE_ANON_KEY;

let _sb = null;
async function sb() {
  if (!_sb) {
    const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
    _sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
  return _sb;
}

// ---------- modo demonstração ----------
const CHAVE = "achadinhos-demo-v1";
function lerDemo() {
  const salvo = localStorage.getItem(CHAVE);
  if (salvo) return JSON.parse(salvo);
  localStorage.setItem(CHAVE, JSON.stringify(EXEMPLOS));
  return structuredClone(EXEMPLOS);
}
function gravarDemo(lista) {
  localStorage.setItem(CHAVE, JSON.stringify(lista));
}
export function resetarDemo() {
  localStorage.removeItem(CHAVE);
  localStorage.removeItem("achadinhos-demo-categorias-v1");
}

function noAr(p) {
  return p.ativo && p.disponivel && (!p.expira_em || new Date(p.expira_em) > new Date());
}

// ---------- vitrine ----------
export async function listarVitrine() {
  if (modoDemo) return lerDemo().filter(noAr).sort(porData);
  const { data, error } = await (await sb())
    .from("produtos")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.filter(noAr);
}

function porData(a, b) {
  return new Date(b.created_at) - new Date(a.created_at);
}

// ---------- painel ----------
export async function sessaoAtual() {
  if (modoDemo) return { email: "demo" };
  const { data } = await (await sb()).auth.getSession();
  return data.session?.user ?? null;
}

export async function entrar(email, senha) {
  const { error } = await (await sb()).auth.signInWithPassword({ email, password: senha });
  if (error) throw new Error("E-mail ou senha incorretos.");
}

export async function sair() {
  if (!modoDemo) await (await sb()).auth.signOut();
}

export async function listarTodos() {
  if (modoDemo) return lerDemo().sort(porData);
  const { data, error } = await (await sb())
    .from("produtos")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

export async function importarDoMercadoLivre(url) {
  if (modoDemo) {
    await new Promise((r) => setTimeout(r, 700));
    return produtoDeExemploImportado(url);
  }
  const { data, error } = await (await sb()).functions.invoke("ml-importar", { body: { url } });
  if (error) throw await erroDaFuncao(error, "ml-importar", "não consegui buscar esse produto agora");
  return data.produto;
}

export async function salvarProduto(p) {
  if (modoDemo) {
    const lista = lerDemo();
    if (p.id) {
      const i = lista.findIndex((x) => x.id === p.id);
      lista[i] = { ...lista[i], ...p };
    } else {
      lista.unshift({
        ...p,
        id: "local-" + crypto.randomUUID(),
        created_at: new Date().toISOString(),
        preco_atualizado_em: new Date().toISOString(),
        ativo: true,
      });
    }
    gravarDemo(lista);
    return;
  }
  const cliente = await sb();
  const { id, _busca, _filaId, created_at, ...campos } = p;
  const q = id
    ? cliente.from("produtos").update(campos).eq("id", id)
    : cliente.from("produtos").insert({ ...campos, preco_atualizado_em: new Date().toISOString() });
  const { error } = await q;
  if (error) {
    if (error.code === "23505") throw new Error("Esse produto do Mercado Livre já está na vitrine.");
    if (error.code === "42501" || /row-level security/i.test(error.message)) {
      throw new Error("Sua conta ainda não está liberada como admin (falta o seu e-mail na tabela admins).");
    }
    if (/JWT|token/i.test(error.message)) throw new Error("Sua sessão expirou: saia e entre de novo.");
    if (/link_ml/.test(error.message) && /null/i.test(error.message))
      throw new Error("Para publicar anúncio sem link do Mercado Livre, rode uma vez no Supabase o arquivo supabase/migrations/20261209000000_lojas.sql (SQL Editor > New query > colar > Run).");
    if (/produtos_um_link/.test(error.message)) throw new Error("O anúncio precisa de pelo menos um link de compra.");
    throw new Error(error.message);
  }
}

export async function atualizarCampos(id, campos) {
  return salvarProduto({ id, ...campos });
}

export async function excluirProduto(id) {
  if (modoDemo) {
    gravarDemo(lerDemo().filter((p) => p.id !== id));
    return;
  }
  const { error } = await (await sb()).from("produtos").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

// ---------- fotos ----------
// Abre a imagem mesmo em navegadores sem createImageBitmap para o tipo (ex.: alguns iPhones).
async function abrirImagem(arquivo) {
  try {
    return await createImageBitmap(arquivo);
  } catch {
    const url = URL.createObjectURL(arquivo);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    }
  }
}

// Reduz e converte para WebP (ou JPEG, se o navegador não gerar WebP).
async function reduzir(arquivo, max = 1200, qualidade = 0.85) {
  const bmp = await abrirImagem(arquivo);
  const w = bmp.width || bmp.naturalWidth, h = bmp.height || bmp.naturalHeight;
  const escala = Math.min(1, max / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.round(w * escala);
  c.height = Math.round(h * escala);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  let blob = await new Promise((ok) => c.toBlob(ok, "image/webp", qualidade));
  if (!blob || blob.type !== "image/webp") blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", qualidade));
  if (!blob) throw new Error("Não consegui ler essa imagem. Tente um print em PNG ou JPG.");
  return blob;
}

function paraDataURL(blob) {
  return new Promise((ok, erro) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = () => erro(new Error("Não consegui ler a imagem."));
    r.readAsDataURL(blob);
  });
}

// Avisa a tela uma vez quando o espaço de fotos do Supabase não está pronto.
export let avisoFotos = null;

export async function enviarFoto(arquivo) {
  if (arquivo.type && !arquivo.type.startsWith("image/")) throw new Error("Esse arquivo não é uma imagem.");
  let blob;
  try {
    blob = await reduzir(arquivo);
  } catch (e) {
    // Último recurso: usa o arquivo original se for um formato que o navegador mostra.
    if (/^image\/(jpeg|png|webp|gif)$/.test(arquivo.type) && arquivo.size < 4.5e6) blob = arquivo;
    else throw new Error("Não consegui ler essa imagem. Tente um print em PNG ou JPG.");
  }
  if (modoDemo) return paraDataURL(blob);

  const cliente = await sb();
  const ext = blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : "jpg";
  const caminho = `${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${ext}`;
  const { error } = await cliente.storage.from("fotos").upload(caminho, blob, { contentType: blob.type });
  if (!error) return cliente.storage.from("fotos").getPublicUrl(caminho).data.publicUrl;

  // Sem o espaço de fotos configurado: guarda a foto (menor) dentro do próprio anúncio
  // para a Gey não ficar travada. O SQL de setup resolve de vez.
  console.warn("Upload no Storage falhou, usando foto embutida:", error);
  avisoFotos = "As fotos estão sendo guardadas dentro do anúncio porque o espaço de fotos do Supabase ainda não foi criado (rode o supabase/SETUP-COMPLETO.sql).";
  return paraDataURL(await reduzir(blob, 800, 0.78).catch(() => blob));
}

// ---------- assistente (IA) ----------
// Traduz os erros das Edge Functions para algo que a Gey entenda.
async function erroDaFuncao(error, nome, padrao) {
  const status = error?.context?.status;
  const comStatus = (e) => Object.assign(e, { status });
  try {
    const corpo = await error.context.json();
    if (corpo?.erro) return comStatus(new Error(corpo.erro));
  } catch {}
  if (error?.name === "FunctionsFetchError" || status === 404) {
    return comStatus(new Error(`a função "${nome}" ainda não está instalada no Supabase`));
  }
  if (status === 401 || status === 403) return comStatus(new Error("sua sessão expirou: saia e entre de novo"));
  return comStatus(new Error(padrao));
}

async function chamarAssistente(corpo) {
  const { data, error } = await (await sb()).functions.invoke("assistente", { body: corpo });
  if (error) throw await erroDaFuncao(error, "assistente", "o assistente não respondeu agora");
  return data;
}

export async function assistenteCriar({ link, loja, imagens, texto }) {
  if (modoDemo) {
    await new Promise((r) => setTimeout(r, 1200));
    const base = produtoDeExemploImportado(link);
    return {
      // Na demonstração, imagem anexada conta como print do anúncio (só informação), igual à IA de verdade.
      produto: { ...base, titulo: "Vestido longo de babado (demonstração)", fotos: imagens.length ? [] : base.fotos },
      prints: imagens,
      campos: {
        mensagem: "Modo demonstração: inventei dados de exemplo. Com o Supabase e a IA ligados, eu leio o link e o print de verdade.",
        faltando: [],
      },
    };
  }
  return chamarAssistente({ modo: "criar", link, loja, imagens, texto });
}

// Interpreta um pedido de gestão ("muda o preço do vestido", "pausa a air fryer") sobre os anúncios publicados.
export async function assistenteGerenciar(pedido, produtos, imagens) {
  if (modoDemo) throw Object.assign(new Error("modo demonstração"), { local: true });
  const data = await chamarAssistente({ modo: "gerenciar", pedido, produtos, imagens });
  return data.gestao;
}

export async function assistenteAjustar(rascunho, pedido) {
  if (modoDemo) {
    await new Promise((r) => setTimeout(r, 600));
    throw new Error("No modo demonstração eu não consigo ajustar por texto. Toque em “editar detalhes”.");
  }
  return chamarAssistente({ modo: "ajustar", rascunho, pedido });
}

// ---------- categorias ----------
const CHAVE_CATS = "achadinhos-demo-categorias-v1";
export let categoriasDeFabrica = false; // true quando a tabela ainda não existe no Supabase

function lerCatsDemo() {
  const salvo = localStorage.getItem(CHAVE_CATS);
  return salvo ? JSON.parse(salvo) : structuredClone(CATEGORIAS_PADRAO);
}
function gravarCatsDemo(l) {
  localStorage.setItem(CHAVE_CATS, JSON.stringify(l));
}
const porOrdem = (a, b) => (a.ordem ?? 0) - (b.ordem ?? 0) || a.nome.localeCompare(b.nome);

export async function listarCategorias({ todas = false } = {}) {
  let lista;
  if (modoDemo) lista = lerCatsDemo();
  else {
    const { data, error } = await (await sb()).from("categorias").select("*").order("ordem");
    if (error) {
      console.warn("Tabela categorias indisponível, usando a lista padrão:", error.message);
      categoriasDeFabrica = true;
      lista = structuredClone(CATEGORIAS_PADRAO);
    } else lista = data;
  }
  lista.sort(porOrdem);
  return todas ? lista : lista.filter((c) => c.ativa !== false);
}

function exigirTabela() {
  if (categoriasDeFabrica) {
    throw new Error("Para editar categorias, rode antes o arquivo supabase/SETUP-COMPLETO.sql no Supabase (SQL Editor).");
  }
}

export async function salvarCategoria(c) {
  const limpo = { nome: c.nome.trim(), imagem: c.imagem ?? null, ordem: c.ordem ?? 0, ativa: c.ativa ?? true };
  if (!limpo.nome) throw new Error("O nome da categoria não pode ficar vazio.");
  if (modoDemo) {
    const l = lerCatsDemo();
    if (l.some((x) => x.id !== c.id && x.nome.toLowerCase() === limpo.nome.toLowerCase())) throw new Error("Já existe uma categoria com esse nome.");
    const i = l.findIndex((x) => x.id === c.id);
    if (i >= 0) l[i] = { ...l[i], ...limpo };
    else l.push({ ...limpo, id: "cat-" + crypto.randomUUID() });
    gravarCatsDemo(l);
    return;
  }
  exigirTabela();
  const cliente = await sb();
  const q = c.id && !String(c.id).startsWith("padrao-")
    ? cliente.from("categorias").update(limpo).eq("id", c.id)
    : cliente.from("categorias").insert(limpo);
  const { error } = await q;
  if (error) throw new Error(error.code === "23505" ? "Já existe uma categoria com esse nome." : error.message);
}

// Renomeia e leva junto os produtos que estavam na categoria antiga.
export async function renomearCategoria(c, novoNome) {
  const antigo = c.nome;
  await salvarCategoria({ ...c, nome: novoNome });
  if (antigo === novoNome.trim()) return;
  if (modoDemo) {
    gravarDemo(lerDemo().map((p) => (p.categoria === antigo ? { ...p, categoria: novoNome.trim() } : p)));
    return;
  }
  const { error } = await (await sb()).from("produtos").update({ categoria: novoNome.trim() }).eq("categoria", antigo);
  if (error) throw new Error("A categoria mudou de nome, mas não consegui atualizar os produtos: " + error.message);
}

export async function excluirCategoria(c) {
  if (modoDemo) {
    gravarCatsDemo(lerCatsDemo().filter((x) => x.id !== c.id));
    return;
  }
  exigirTabela();
  const { error } = await (await sb()).from("categorias").delete().eq("id", c.id);
  if (error) throw new Error(error.message);
}

export async function reordenarCategorias(lista) {
  if (modoDemo) {
    const l = lerCatsDemo();
    lista.forEach((c, i) => {
      const x = l.find((y) => y.id === c.id);
      if (x) x.ordem = (i + 1) * 10;
    });
    gravarCatsDemo(l);
    return;
  }
  exigirTabela();
  const cliente = await sb();
  for (const [i, c] of lista.entries()) {
    const { error } = await cliente.from("categorias").update({ ordem: (i + 1) * 10 }).eq("id", c.id);
    if (error) throw new Error(error.message);
  }
}

// ---------- fila: produtos enviados pelo botão "Mandar pra Genally", esperando aprovação ----------
const CHAVE_FILA = "genally-fila-v1";
export let filaLocal = modoDemo; // true quando a tabela "fila" ainda não existe: guarda neste navegador
const lerFilaLocal = () => JSON.parse(localStorage.getItem(CHAVE_FILA) || "[]");
const gravarFilaLocal = (l) => localStorage.setItem(CHAVE_FILA, JSON.stringify(l));
const semTabela = (error) => error && (error.code === "42P01" || error.code === "PGRST205" || /relation .*(fila|ajustes)|(fila|ajustes).*schema cache/i.test(error.message));

export async function listarFila() {
  if (!filaLocal) {
    const { data, error } = await (await sb()).from("fila").select("*").order("created_at");
    if (!error) return data.map((r) => ({ id: r.id, ...r.dados }));
    if (!semTabela(error)) throw new Error(error.message);
    console.warn("Tabela fila indisponível, guardando neste navegador:", error.message);
    filaLocal = true;
  }
  return lerFilaLocal();
}

export async function adicionarFila(dados) {
  if (!filaLocal) {
    const { error } = await (await sb()).from("fila").insert({ dados });
    if (!error) return;
    if (!semTabela(error)) throw new Error(error.message);
    filaLocal = true;
  }
  gravarFilaLocal([...lerFilaLocal(), { id: crypto.randomUUID(), ...dados }]);
}

export async function atualizarFila(id, dados) {
  const { id: _, ...limpo } = dados;
  if (!filaLocal) {
    const { error } = await (await sb()).from("fila").update({ dados: limpo }).eq("id", id);
    if (error) throw new Error(error.message);
    return;
  }
  gravarFilaLocal(lerFilaLocal().map((x) => (x.id === id ? { id, ...limpo } : x)));
}

export async function removerFila(id) {
  if (!filaLocal) {
    const { error } = await (await sb()).from("fila").delete().eq("id", id);
    if (error) throw new Error(error.message);
    return;
  }
  gravarFilaLocal(lerFilaLocal().filter((x) => x.id !== id));
}

// ---------- ajustes (códigos de afiliado) ----------
const CHAVE_AJUSTES = "genally-ajustes-v1";
export let ajustesLocais = modoDemo;
export async function lerAjuste(chave) {
  if (!ajustesLocais) {
    const { data, error } = await (await sb()).from("ajustes").select("valor").eq("chave", chave).maybeSingle();
    if (!error) return data?.valor ?? null;
    if (!semTabela(error) && !/ajustes/.test(error.message)) throw new Error(error.message);
    ajustesLocais = true;
  }
  return JSON.parse(localStorage.getItem(CHAVE_AJUSTES) || "{}")[chave] ?? null;
}
export async function salvarAjuste(chave, valor) {
  if (!ajustesLocais) {
    const { error } = await (await sb()).from("ajustes").upsert({ chave, valor, atualizado_em: new Date().toISOString() });
    if (!error) return;
    if (!semTabela(error) && !/ajustes/.test(error.message)) throw new Error(error.message);
    ajustesLocais = true;
  }
  const tudo = JSON.parse(localStorage.getItem(CHAVE_AJUSTES) || "{}");
  tudo[chave] = valor;
  localStorage.setItem(CHAVE_AJUSTES, JSON.stringify(tudo));
}

// ---------- métricas (Dash) ----------
// Erro "tabela/função não existe": o SQL das métricas ainda não foi rodado no Supabase
export function faltaSetupMetricas(e) {
  return /painel_dash|eventos|PGRST202|42883|42P01|schema cache/i.test(`${e?.code} ${e?.message}`);
}

export async function lerDash(dias = 30) {
  if (modoDemo) return dashDemo(dias);
  const { data, error } = await (await sb()).rpc("painel_dash", { dias });
  if (error) throw error;
  return data;
}

// Modo demonstração: eventos de exemplo (sorteio fixo) + os registrados neste navegador, somados como o SQL faz
function dashDemo(dias) {
  const tz = "America/Sao_Paulo";
  const diaDe = (d) => new Date(d).toLocaleDateString("en-CA", { timeZone: tz });
  const somar = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const hoje = diaDe(Date.now());
  const semana = somar(hoje, -((new Date(hoje + "T12:00:00Z").getUTCDay() + 6) % 7));
  const mes = hoje.slice(0, 8) + "01";
  dias = Math.max(1, Math.min(366, dias));
  const desde = somar(hoje, -(dias - 1));
  const produtos = lerDemo();

  // sorteio com semente: sempre os mesmos números de exemplo
  let semente = 7;
  const sorte = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);
  const origens = ["Instagram", "Instagram", "Instagram", "WhatsApp", "WhatsApp", "TikTok", "Direto", "Google"];
  const lojas = ["ml", "amazon", "shopee", "tiktok"];
  const ev = [];
  for (let i = 120; i >= 0; i--) {
    const dia = somar(hoje, -i);
    const fimDeSemana = [0, 6].includes(new Date(dia + "T12:00:00Z").getUTCDay());
    const pessoas = Math.round((38 + (120 - i) * 0.35) * (fimDeSemana ? 1.25 : 1) * (0.8 + sorte() * 0.4) * (i === 0 ? 0.55 : 1));
    for (let v = 0; v < pessoas; v++) {
      const visitante = "demo" + Math.floor(sorte() * 900);
      const origem = origens[Math.floor(sorte() * origens.length)];
      const paginas = 1 + Math.floor(sorte() * 3);
      for (let k = 0; k < paginas; k++) ev.push({ dia, tipo: "visita", visitante, origem });
      if (sorte() < 0.55) {
        const p = produtos[Math.floor(sorte() * produtos.length)];
        ev.push({ dia, tipo: "produto", visitante, produto_id: p?.id });
        if (sorte() < 0.45) ev.push({ dia, tipo: "clique", visitante, produto_id: p?.id, loja: lojas[Math.floor(sorte() * (sorte() < 0.7 ? 2 : 4))] });
      }
    }
  }
  try {
    for (const e of JSON.parse(localStorage.getItem("genally-eventos-demo") || "[]")) ev.push({ ...e, dia: diaDe(e.criado_em) });
  } catch { /* ignora */ }

  const entre = (a, b) => ev.filter((e) => e.dia >= a && e.dia <= b);
  const resumoDe = (l) => ({
    visitantes: new Set(l.filter((e) => e.tipo === "visita").map((e) => e.visitante)).size,
    acessos: l.filter((e) => e.tipo === "visita").length,
    vistos: l.filter((e) => e.tipo === "produto").length,
    cliques: l.filter((e) => e.tipo === "clique").length,
  });
  const noPeriodo = entre(desde, hoje);
  const contar = (lista, chave, filtro) => {
    const m = new Map();
    for (const e of lista) if (filtro(e)) m.set(e[chave], (m.get(e[chave]) ?? 0) + 1);
    return [...m];
  };
  const diario = [];
  for (let d = desde; d <= hoje; d = somar(d, 1)) diario.push({ dia: d, ...resumoDe(entre(d, d)) });
  const porProduto = new Map();
  for (const e of noPeriodo) {
    if (!e.produto_id || (e.tipo !== "clique" && e.tipo !== "produto")) continue;
    const r = porProduto.get(e.produto_id) ?? { id: e.produto_id, titulo: produtos.find((p) => p.id === e.produto_id)?.titulo ?? "(produto removido)", cliques: 0, vistos: 0 };
    r[e.tipo === "clique" ? "cliques" : "vistos"]++;
    porProduto.set(e.produto_id, r);
  }
  const origemVis = new Map();
  for (const e of noPeriodo) if (e.tipo === "visita") (origemVis.get(e.origem || "Direto") ?? origemVis.set(e.origem || "Direto", new Set()).get(e.origem || "Direto")).add(e.visitante);

  return {
    exemplo: true,
    hoje, desde,
    resumo: {
      hoje: resumoDe(entre(hoje, hoje)), ontem: resumoDe(entre(somar(hoje, -1), somar(hoje, -1))),
      semana: resumoDe(entre(semana, hoje)), mes: resumoDe(entre(mes, hoje)), periodo: resumoDe(noPeriodo),
    },
    diario,
    produtos: [...porProduto.values()].sort((a, b) => b.cliques - a.cliques || b.vistos - a.vistos).slice(0, 10),
    lojas: contar(noPeriodo, "loja", (e) => e.tipo === "clique" && e.loja).map(([loja, cliques]) => ({ loja, cliques })).sort((a, b) => b.cliques - a.cliques),
    origens: [...origemVis].map(([origem, s]) => ({ origem, visitantes: s.size })).sort((a, b) => b.visitantes - a.visitantes).slice(0, 8),
  };
}
