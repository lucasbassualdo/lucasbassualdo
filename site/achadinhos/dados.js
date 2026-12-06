// Camada de dados: Supabase quando configurado, senão localStorage com exemplos.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";
import { EXEMPLOS, produtoDeExemploImportado } from "./exemplos.js";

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
  if (error) {
    let msg = "Não consegui buscar esse produto agora.";
    try {
      msg = (await error.context.json()).erro || msg;
    } catch {}
    throw new Error(msg);
  }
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
  const { id, ...campos } = p;
  const q = id
    ? cliente.from("produtos").update(campos).eq("id", id)
    : cliente.from("produtos").insert({ ...campos, preco_atualizado_em: new Date().toISOString() });
  const { error } = await q;
  if (error) {
    if (error.code === "23505") throw new Error("Esse produto do Mercado Livre já está na vitrine.");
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
// Reduz para no máximo 1200 px e converte para WebP antes de enviar.
async function reduzir(arquivo, max = 1200) {
  const bmp = await createImageBitmap(arquivo);
  const escala = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * escala);
  c.height = Math.round(bmp.height * escala);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob(ok, "image/webp", 0.85));
}

export async function enviarFoto(arquivo) {
  if (!arquivo.type.startsWith("image/")) throw new Error("Esse arquivo não é uma imagem.");
  const blob = await reduzir(arquivo);
  if (modoDemo) {
    return await new Promise((ok) => {
      const r = new FileReader();
      r.onload = () => ok(r.result);
      r.readAsDataURL(blob);
    });
  }
  const cliente = await sb();
  const caminho = `${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.webp`;
  const { error } = await cliente.storage.from("fotos").upload(caminho, blob, { contentType: "image/webp" });
  if (error) throw new Error("Não consegui enviar a foto: " + error.message);
  return cliente.storage.from("fotos").getPublicUrl(caminho).data.publicUrl;
}

// ---------- assistente (IA) ----------
async function chamarAssistente(corpo) {
  const { data, error } = await (await sb()).functions.invoke("assistente", { body: corpo });
  if (error) {
    let msg = "O assistente não respondeu agora.";
    try {
      msg = (await error.context.json()).erro || msg;
    } catch {}
    throw new Error(msg);
  }
  return data;
}

export async function assistenteCriar({ link, imagens, texto }) {
  if (modoDemo) {
    await new Promise((r) => setTimeout(r, 1200));
    const base = produtoDeExemploImportado(link);
    return {
      produto: { ...base, titulo: "Vestido longo de babado (demonstração)", fotos: imagens.length ? imagens : base.fotos },
      campos: {
        mensagem: "Modo demonstração: inventei dados de exemplo. Com o Supabase e a IA ligados, eu leio o link e o print de verdade.",
        faltando: [],
      },
    };
  }
  return chamarAssistente({ modo: "criar", link, imagens, texto });
}

export async function assistenteAjustar(rascunho, pedido) {
  if (modoDemo) {
    await new Promise((r) => setTimeout(r, 600));
    throw new Error("No modo demonstração eu não consigo ajustar por texto. Toque em “editar detalhes”.");
  }
  return chamarAssistente({ modo: "ajustar", rascunho, pedido });
}
