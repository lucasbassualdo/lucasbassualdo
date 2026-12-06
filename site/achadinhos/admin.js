import {
  modoDemo, resetarDemo, sessaoAtual, entrar, sair,
  listarTodos, importarDoMercadoLivre, salvarProduto, atualizarCampos, excluirProduto, enviarFoto,
} from "./dados.js";
import { LOJAS, TIPOS, linkValido, dinheiro, desconto, esc, quando, expiracaoPara, milhar, semAcento } from "./comum.js";

const $ = (s) => document.querySelector(s);
const OUTRAS = LOJAS.filter((l) => l.id !== "ml");

let rascunho = null;   // produto em edição
let todos = [];

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(t._timer);
  t._timer = setTimeout(() => (t.hidden = true), 3200);
}

// ---------- telas ----------
async function iniciar() {
  $("#aviso-demo").hidden = !modoDemo;
  const user = await sessaoAtual();
  $("#tela-login").hidden = !!user;
  $("#tela-painel").hidden = !user;
  $("#sair").hidden = !user || modoDemo;
  if (user) await carregarLista();
}

$("#form-login").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  $("#erro-login").textContent = "";
  try {
    await entrar(f.get("email"), f.get("senha"));
    await iniciar();
  } catch (err) {
    $("#erro-login").textContent = err.message;
  }
});

$("#sair").addEventListener("click", async () => {
  await sair();
  location.reload();
});

$("#resetar-demo").addEventListener("click", () => {
  resetarDemo();
  location.reload();
});

// ---------- passo 1: buscar no Mercado Livre ----------
$("#form-link").addEventListener("submit", async (e) => {
  e.preventDefault();
  const url = $("#link-ml").value.trim();
  $("#erro-link").textContent = "";
  if (!linkValido(url, LOJAS[0])) {
    $("#erro-link").textContent = "Esse link não parece ser do Mercado Livre. Confira e cole de novo.";
    return;
  }
  const botao = $("#buscar");
  botao.disabled = true;
  botao.textContent = "buscando…";
  try {
    const dados = await importarDoMercadoLivre(url);
    abrirRascunho({ ...dados, link_ml: url, tipo: "achadinho" }, { origem: "ml" });
  } catch (err) {
    abrirRascunho({ link_ml: url, tipo: "achadinho", fotos: [] }, { origem: "falhou", motivo: err.message });
  } finally {
    botao.disabled = false;
    botao.textContent = "buscar produto";
  }
});

$("#manual").addEventListener("click", () => {
  const url = $("#link-ml").value.trim();
  $("#erro-link").textContent = "";
  if (!linkValido(url, LOJAS[0])) {
    $("#erro-link").textContent = "Cole primeiro o link do Mercado Livre: é ele que vai no botão da vitrine.";
    $("#link-ml").focus();
    return;
  }
  abrirRascunho({ link_ml: url, tipo: "achadinho", fotos: [] }, { origem: "manual" });
});

// ---------- números em formato brasileiro ----------
function lerNumero(txt) {
  const t = String(txt ?? "").replace(/[^\d,.]/g, "");
  if (!t) return null;
  const normal = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t;
  const n = Number(normal);
  return Number.isFinite(n) ? n : null;
}
function mostrarNumero(n, casas = 2) {
  return n == null ? "" : n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

// ---------- fotos ----------
function renderFotos() {
  const fotos = rascunho?.fotos ?? [];
  $("#fotos").innerHTML =
    fotos.map((f, i) => `
      <div class="p-foto">
        <img src="${esc(f)}" alt="foto ${i + 1}">
        ${i === 0 ? `<span class="p-foto__capa">capa</span>` : `<button type="button" class="p-foto__capa-btn" data-capa="${i}">usar como capa</button>`}
        <button type="button" class="p-foto__tirar" data-tirar="${i}" aria-label="Tirar foto ${i + 1}">×</button>
      </div>`).join("") +
    `<button type="button" class="p-foto p-foto--add" id="add-foto"><span>+</span>adicionar foto</button>`;
}

async function adicionarArquivos(arquivos) {
  const imagens = [...arquivos].filter((a) => a.type.startsWith("image/"));
  if (!imagens.length || !rascunho) return;
  $("#enviando").hidden = false;
  try {
    for (const a of imagens) {
      const url = await enviarFoto(a);
      rascunho.fotos = [...(rascunho.fotos ?? []), url];
      renderFotos();
    }
  } catch (err) {
    toast(err.message);
  } finally {
    $("#enviando").hidden = true;
  }
}

$("#fotos").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.id === "add-foto") $("#input-fotos").click();
  if (b.dataset.tirar) {
    rascunho.fotos.splice(Number(b.dataset.tirar), 1);
    renderFotos();
  }
  if (b.dataset.capa) {
    const [f] = rascunho.fotos.splice(Number(b.dataset.capa), 1);
    rascunho.fotos.unshift(f);
    renderFotos();
  }
});
$("#input-fotos").addEventListener("change", (e) => {
  adicionarArquivos(e.target.files);
  e.target.value = "";
});
document.addEventListener("paste", (e) => {
  if ($("#passo-oferta").hidden) return;
  const arquivos = [...(e.clipboardData?.files ?? [])];
  if (arquivos.length) {
    e.preventDefault();
    adicionarArquivos(arquivos);
  }
});
const zona = $("#passo-oferta");
zona.addEventListener("dragover", (e) => {
  e.preventDefault();
  zona.classList.add("arrastando");
});
zona.addEventListener("dragleave", () => zona.classList.remove("arrastando"));
zona.addEventListener("drop", (e) => {
  e.preventDefault();
  zona.classList.remove("arrastando");
  adicionarArquivos(e.dataTransfer.files);
});

// ---------- passo 2: conferir ----------
function abrirRascunho(p, { editando = false, origem = "ml", motivo = "" } = {}) {
  rascunho = { ...p, fotos: [...(p.fotos ?? [])] };
  $("#titulo-passo").textContent = editando ? "editar oferta" : origem === "ml" ? "confira e publique" : "preencha e publique";
  $("#publicar").textContent = editando ? "salvar alterações" : "publicar na vitrine";

  const aviso = $("#aviso-origem");
  aviso.hidden = editando;
  aviso.className = "p-aviso" + (origem === "falhou" ? " p-aviso--erro" : "");
  aviso.textContent =
    origem === "ml" ? "Puxei os dados do Mercado Livre. Confira e ajuste o que quiser."
    : origem === "falhou" ? `Não consegui puxar os dados automaticamente (${motivo}). Sem problema: anexe as fotos ou um print e preencha abaixo.`
    : "Anexe as fotos ou um print e preencha abaixo.";

  renderFotos();
  $("#campo-titulo").value = p.titulo ?? "";
  $("#campo-preco").value = mostrarNumero(p.preco);
  $("#campo-preco-original").value = mostrarNumero(p.preco_original);
  $("#campo-descricao").value = p.descricao ?? "";
  $("#campo-nota").value = p.avaliacao_media ? mostrarNumero(Number(p.avaliacao_media), 1) : "";
  $("#campo-avaliacoes").value = p.avaliacao_total ?? "";
  document.querySelector(`input[name="tipo"][value="${p.tipo ?? "achadinho"}"]`).checked = true;

  const temOutros = OUTRAS.some((l) => p[l.chave]);
  marcarOutros(temOutros);
  for (const l of OUTRAS) {
    const campo = $(`#link-${l.id}`);
    campo.value = p[l.chave] ?? "";
    campo.classList.remove("invalido");
  }
  $("#campo-categoria").value = p.categoria ?? "";
  $("#campo-tags").value = (p.tags ?? []).join(", ");
  $("#lista-categorias").innerHTML = [...new Set(todos.map((x) => x.categoria).filter(Boolean))]
    .map((c) => `<option value="${esc(c)}">`).join("");
  $("#erro-publicar").textContent = "";

  $("#passo-link").hidden = true;
  $("#passo-oferta").hidden = false;
  $("#passo-oferta").scrollIntoView({ behavior: "smooth", block: "start" });
}

function marcarOutros(sim) {
  document.querySelectorAll("[data-outros]").forEach((b) => b.classList.toggle("ativo", (b.dataset.outros === "sim") === sim));
  $("#outros").hidden = !sim;
  if (sim) setTimeout(() => $("#link-amazon").focus(), 50);
}

document.querySelectorAll("[data-outros]").forEach((b) =>
  b.addEventListener("click", () => marcarOutros(b.dataset.outros === "sim")),
);

function fecharRascunho() {
  rascunho = null;
  $("#passo-oferta").hidden = true;
  $("#passo-link").hidden = false;
  $("#link-ml").value = "";
}

$("#cancelar").addEventListener("click", fecharRascunho);

$("#publicar").addEventListener("click", async () => {
  if (!rascunho) return;
  $("#erro-publicar").textContent = "";

  const usarOutros = !$("#outros").hidden;
  const links = {};
  for (const l of OUTRAS) {
    const campo = $(`#link-${l.id}`);
    const v = usarOutros ? campo.value.trim() : "";
    campo.classList.remove("invalido");
    if (v && !linkValido(v, l)) {
      campo.classList.add("invalido");
      $("#erro-publicar").textContent = `O link em “${l.nome}” não é da ${l.nome}. Confira e cole de novo.`;
      return;
    }
    links[l.chave] = v || null;
  }

  const tipo = document.querySelector('input[name="tipo"]:checked').value;
  const titulo = $("#campo-titulo").value.trim();
  const preco = lerNumero($("#campo-preco").value);
  let precoOriginal = lerNumero($("#campo-preco-original").value);
  const nota = lerNumero($("#campo-nota").value);
  const avaliacoes = lerNumero($("#campo-avaliacoes").value);
  const problema =
    !rascunho.fotos?.length ? "Anexe pelo menos uma foto (pode ser o print do anúncio)."
    : !titulo ? "O título não pode ficar vazio."
    : preco == null || preco <= 0 ? "Preencha o preço agora (ex.: 99,90)."
    : nota != null && (nota < 0 || nota > 5) ? "A nota vai de 0 a 5."
    : "";
  if (problema) {
    $("#erro-publicar").textContent = problema;
    return;
  }
  if (precoOriginal != null && precoOriginal <= preco) precoOriginal = null;
  const precoMudou = rascunho.preco !== preco;
  const tipoMudou = rascunho.tipo !== tipo;
  const produto = {
    ...rascunho,
    ...links,
    titulo,
    preco,
    preco_original: precoOriginal,
    descricao: $("#campo-descricao").value.trim() || null,
    avaliacao_media: nota || null,
    avaliacao_total: nota ? Math.round(avaliacoes ?? 0) || null : null,
    tipo,
    categoria: $("#campo-categoria").value.trim() || null,
    tags: $("#campo-tags").value.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean),
  };
  if (precoMudou) produto.preco_atualizado_em = new Date().toISOString();
  if (produto.disponivel === undefined) produto.disponivel = true;
  if (!produto.id || tipoMudou) produto.expira_em = expiracaoPara(tipo);
  delete produto._busca;

  const botao = $("#publicar");
  botao.disabled = true;
  try {
    await salvarProduto(produto);
    toast(produto.id ? "Alterações salvas ✦" : "Publicado na vitrine ✦");
    fecharRascunho();
    await carregarLista();
  } catch (err) {
    $("#erro-publicar").textContent = err.message;
  } finally {
    botao.disabled = false;
  }
});

// ---------- lista ----------
function situacao(p) {
  if (!p.disponivel) return `<span class="fora">saiu do ar no Mercado Livre</span>`;
  if (!p.ativo) return `<span class="fora">pausado</span>`;
  if (p.expira_em && new Date(p.expira_em) < new Date()) return `<span class="fora">vencido em ${quando(p.expira_em)}</span>`;
  if (p.expira_em) return `no ar até ${quando(p.expira_em)}`;
  return "no ar";
}

function noAr(p) {
  return p.ativo && p.disponivel && (!p.expira_em || new Date(p.expira_em) > new Date());
}

function renderLista() {
  const termo = semAcento($("#filtro-lista").value);
  const lista = todos.filter((p) => !termo || semAcento(p.titulo).includes(termo));
  $("#lista").innerHTML = lista.length
    ? lista.map((p) => {
        const lojas = LOJAS.filter((l) => p[l.chave]).map((l) => l.nome).join(", ");
        const vencido = p.expira_em && new Date(p.expira_em) < new Date();
        return `
        <li class="p-item ${noAr(p) ? "" : "p-item--fora"}">
          <img src="${esc(p.fotos?.[0] ?? "")}" alt="">
          <div>
            <p class="p-item__titulo">${esc(p.titulo)}</p>
            <p class="p-item__meta">${TIPOS[p.tipo]?.nome} · ${dinheiro(p.preco)} · ${esc(lojas)} · ${situacao(p)}</p>
          </div>
          <div class="p-item__acoes">
            <button data-acao="editar" data-id="${esc(p.id)}">editar</button>
            ${vencido ? `<button data-acao="renovar" data-id="${esc(p.id)}">renovar</button>` : ""}
            <button data-acao="pausar" data-id="${esc(p.id)}">${p.ativo ? "pausar" : "voltar pro ar"}</button>
            <button data-acao="excluir" data-id="${esc(p.id)}">excluir</button>
          </div>
        </li>`;
      }).join("")
    : `<li class="p-dica">Nenhuma oferta ainda. Cole o primeiro link aí em cima ✦</li>`;
}

async function carregarLista() {
  try {
    todos = await listarTodos();
  } catch (err) {
    $("#lista").innerHTML = `<li class="p-erro">Não consegui carregar a lista: ${esc(err.message)}</li>`;
    return;
  }
  renderLista();
}

$("#filtro-lista").addEventListener("input", renderLista);

$("#lista").addEventListener("click", async (e) => {
  const b = e.target.closest("button[data-acao]");
  if (!b) return;
  const p = todos.find((x) => x.id === b.dataset.id);
  if (!p) return;
  try {
    if (b.dataset.acao === "editar") {
      abrirRascunho(p, { editando: true });
      return;
    }
    if (b.dataset.acao === "renovar") {
      await atualizarCampos(p.id, { expira_em: expiracaoPara(p.tipo), ativo: true });
      toast("Renovada ✦");
    }
    if (b.dataset.acao === "pausar") {
      await atualizarCampos(p.id, { ativo: !p.ativo });
      toast(p.ativo ? "Pausada" : "De volta na vitrine ✦");
    }
    if (b.dataset.acao === "excluir") {
      if (!confirm(`Excluir “${p.titulo}” da vitrine?`)) return;
      await excluirProduto(p.id);
      toast("Excluída");
    }
    await carregarLista();
  } catch (err) {
    toast(err.message);
  }
});

iniciar();
