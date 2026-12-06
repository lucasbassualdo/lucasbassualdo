import {
  modoDemo, resetarDemo, sessaoAtual, entrar, sair,
  listarTodos, importarDoMercadoLivre, salvarProduto, atualizarCampos, excluirProduto, enviarFoto,
  assistenteCriar, assistenteAjustar,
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
  if (user) {
    chatInicio();
    await carregarLista();
  }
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
  chatInicio();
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

// =====================================================================
// Assistente em formato de chat
// =====================================================================
const chat = {
  etapa: "link",      // link | preco | tipo | outros | links | confirmar | ocupado
  link: null,
  rascunho: null,
  pendentes: [],      // imagens enviadas antes do link
  anexos: [],         // [{ url } | { carregando: true }] na caixa de envio
};

const ROTULO_TIPO = { dia: "✦ promo do dia", semana: "promo da semana", achadinho: "achadinho" };

function rolarChat() {
  const m = $("#chat-mensagens");
  m.scrollTop = m.scrollHeight;
}

function msg(quem, html, chips = []) {
  const el = document.createElement("div");
  el.className = `chat__msg chat__msg--${quem}`;
  el.innerHTML =
    `<div class="chat__bolha">${html}</div>` +
    (chips.length
      ? `<div class="chat__chips">${chips.map((c) => `<button type="button" data-chip="${esc(c.acao)}" class="${c.principal ? "principal" : ""}">${esc(c.texto)}</button>`).join("")}</div>`
      : "");
  $("#chat-mensagens").appendChild(el);
  rolarChat();
  return el;
}

function digitando(texto = "pensando") {
  $("#chat-status").textContent = texto + "…";
  return msg("bot", `<span class="chat__digitando"><i></i><i></i><i></i></span>`);
}
function pararDigitando(el) {
  el?.remove();
  $("#chat-status").textContent = "pronto";
}

function desativarChipsAnteriores() {
  document.querySelectorAll(".chat__chips button").forEach((b) => (b.disabled = true));
}

function cartaoPrevia(p, { comBotoes = false } = {}) {
  const off = desconto(p);
  const lojas = LOJAS.filter((l) => p[l.chave]);
  return `
    <div class="chat__previa">
      ${p.fotos?.[0] ? `<img src="${esc(p.fotos[0])}" alt="">` : `<div class="chat__sem-foto">sem foto</div>`}
      <div>
        ${p.tipo ? `<span class="selo selo--${p.tipo} selo--estatico">${TIPOS[p.tipo].nome}</span>` : ""}
        <p class="chat__previa-titulo">${esc(p.titulo || "(sem título)")}</p>
        <p class="chat__previa-preco">${off ? `<s>${dinheiro(p.preco_original)}</s> ` : ""}<strong>${p.preco ? dinheiro(p.preco) : "preço a definir"}</strong>${off ? ` <small>-${off}%</small>` : ""}</p>
        ${p.avaliacao_media ? `<p class="chat__previa-nota">★ ${String(p.avaliacao_media).replace(".", ",")} (${milhar(p.avaliacao_total ?? 0)})</p>` : ""}
        ${p.fotos?.length > 1 ? `<p class="chat__previa-nota">${p.fotos.length} fotos</p>` : ""}
        ${comBotoes ? `<div class="chat__previa-lojas">${lojas.map((l) => `<span class="comprar comprar--${l.id}">${l.botao}</span>`).join("")}</div>` : ""}
      </div>
    </div>`;
}

function chatInicio() {
  pararDeOuvir();
  Object.assign(chat, { etapa: "link", link: null, rascunho: null, pendentes: [], textoPendente: "", anexos: [] });
  renderAnexos();
  $("#chat-mensagens").innerHTML = "";
  $("#erro-link").textContent = "";
  msg("bot", "Oi, Gey! ✦ Me manda o <strong>link do Mercado Livre</strong> do produto. Se quiser, anexa um <strong>print do anúncio</strong> ou uma foto 📎, ou toque no 🎤 e me conta o que sabe do produto: eu monto o anúncio pra você.");
}

// ---------- anexos na caixa de envio ----------
function renderAnexos() {
  $("#chat-anexos").innerHTML = chat.anexos
    .map((a, i) => a.carregando
      ? `<div class="chat__anexo chat__anexo--carregando">enviando…</div>`
      : `<div class="chat__anexo"><img src="${esc(a.url)}" alt=""><button type="button" data-tirar-anexo="${i}" aria-label="Tirar">×</button></div>`)
    .join("");
}

async function anexar(arquivos) {
  const imagens = [...arquivos].filter((a) => a.type.startsWith("image/"));
  for (const arq of imagens) {
    const marcador = { carregando: true };
    chat.anexos.push(marcador);
    renderAnexos();
    try {
      marcador.url = await enviarFoto(arq);
      delete marcador.carregando;
    } catch (err) {
      chat.anexos.splice(chat.anexos.indexOf(marcador), 1);
      toast(err.message);
    }
    renderAnexos();
  }
}

$("#chat-anexos").addEventListener("click", (e) => {
  const b = e.target.closest("[data-tirar-anexo]");
  if (!b) return;
  chat.anexos.splice(Number(b.dataset.tirarAnexo), 1);
  renderAnexos();
});
$("#chat-clipe").addEventListener("click", () => $("#chat-arquivo").click());
$("#chat-arquivo").addEventListener("change", (e) => {
  anexar(e.target.files);
  e.target.value = "";
});
document.addEventListener("paste", (e) => {
  if ($("#passo-link").hidden || $("#tela-painel").hidden) return;
  const arquivos = [...(e.clipboardData?.files ?? [])];
  if (arquivos.length) {
    e.preventDefault();
    anexar(arquivos);
  }
});
$("#passo-link").addEventListener("dragover", (e) => {
  e.preventDefault();
  $("#passo-link").classList.add("arrastando");
});
$("#passo-link").addEventListener("dragleave", () => $("#passo-link").classList.remove("arrastando"));
$("#passo-link").addEventListener("drop", (e) => {
  e.preventDefault();
  $("#passo-link").classList.remove("arrastando");
  anexar(e.dataTransfer.files);
});

const caixa = $("#chat-texto");
caixa.addEventListener("input", () => {
  caixa.style.height = "auto";
  caixa.style.height = Math.min(caixa.scrollHeight, 140) + "px";
});
caixa.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    $("#chat-form").requestSubmit();
  }
});
$("#chat-novo").addEventListener("click", chatInicio);

// ---------- envio de mensagem ----------
const URL_RE = /https?:\/\/[^\s<>"']+/gi;

$("#chat-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (chat.etapa === "ocupado") return;
  if (chat.anexos.some((a) => a.carregando)) {
    toast("Espera a foto terminar de enviar ✦");
    return;
  }
  const texto = caixa.value.trim();
  const imagens = chat.anexos.map((a) => a.url);
  if (!texto && !imagens.length) return;

  msg("eu",
    (texto ? `<p>${esc(texto).replace(/\n/g, "<br>")}</p>` : "") +
    (imagens.length ? `<div class="chat__miniaturas">${imagens.map((u) => `<img src="${esc(u)}" alt="">`).join("")}</div>` : ""));
  caixa.value = "";
  caixa.style.height = "auto";
  chat.anexos = [];
  renderAnexos();
  desativarChipsAnteriores();
  await responder(texto, imagens);
});

$("#chat-mensagens").addEventListener("click", async (e) => {
  const b = e.target.closest("button[data-chip]");
  if (!b || b.disabled || chat.etapa === "ocupado") return;
  desativarChipsAnteriores();
  msg("eu", `<p>${esc(b.textContent)}</p>`);
  await acao(b.dataset.chip);
});

async function responder(texto, imagens) {
  const urls = texto.match(URL_RE) ?? [];
  const linkML = urls.find((u) => linkValido(u, LOJAS[0]));

  // Novo link do Mercado Livre: começa (ou recomeça) um anúncio
  if (linkML && (!chat.rascunho || chat.etapa === "link")) {
    chat.link = linkML;
    const extra = [chat.textoPendente, texto.replace(linkML, "").trim()].filter(Boolean).join("\n");
    return criar([...chat.pendentes, ...imagens], extra);
  }
  if (linkML && chat.rascunho) {
    chat.proximoLink = linkML;
    return msg("bot", "Esse é outro produto? Posso descartar o anúncio atual e começar um novo com esse link.", [
      { texto: "começar novo com esse link", acao: "trocar-link", principal: true },
      { texto: "não, continuar este", acao: "continuar" },
    ]);
  }

  if (chat.etapa === "link") {
    if (chat.link && (imagens.length || texto)) return criar([...chat.pendentes, ...imagens], [chat.textoPendente, texto].filter(Boolean).join("\n"));
    if (imagens.length) chat.pendentes.push(...imagens);
    if (texto) chat.textoPendente = [chat.textoPendente, texto].filter(Boolean).join("\n");
    return msg("bot", imagens.length || texto
      ? "Recebi ✓ Agora me manda o <strong>link do Mercado Livre</strong>: é ele que vai no botão da vitrine e garante a sua comissão."
      : "Pra começar, cola aqui o <strong>link do Mercado Livre</strong> do produto (de preferência o seu link de afiliado).");
  }

  if (chat.etapa === "preco") {
    const n = lerNumero(texto);
    if (n && n > 0) {
      chat.rascunho.preco = n;
      msg("bot", `Anotado: <strong>${dinheiro(n)}</strong> ✓`);
      return perguntarTipo();
    }
    return msg("bot", "Não entendi o preço. Escreve só o valor, por exemplo <strong>89,90</strong>.");
  }

  if (chat.etapa === "links") {
    if (imagens.length) adicionarFotosAoRascunho(imagens);
    if (!urls.length) {
      if (!texto) return;
      return msg("bot", "Cola aqui os links da Amazon, Shopee ou TikTok. Se não tiver mais nenhum, toque em <strong>pronto</strong>.", [{ texto: "pronto", acao: "pronto", principal: true }]);
    }
    const aceitos = [], recusados = [];
    for (const u of urls) {
      const loja = OUTRAS.find((l) => linkValido(u, l));
      if (loja) {
        chat.rascunho[loja.chave] = u;
        aceitos.push(loja.nome);
      } else recusados.push(u);
    }
    const temAlgum = OUTRAS.filter((l) => chat.rascunho[l.chave]).map((l) => `✓ ${l.nome}`).join("<br>");
    return msg("bot",
      (aceitos.length ? `Anotei: <strong>${aceitos.join(", ")}</strong>.<br>` : "") +
      (recusados.length ? `Esse link eu não reconheci como Amazon, Shopee ou TikTok: <em>${esc(recusados[0])}</em><br>` : "") +
      (temAlgum ? `<br>Botões extras:<br>${temAlgum}` : "") +
      "<br><br>Tem mais algum? Se não, toque em <strong>pronto</strong>.",
      [{ texto: "pronto", acao: "pronto", principal: true }]);
  }

  // Revisão: fotos novas entram no anúncio; texto livre vira pedido de ajuste para a IA
  if (imagens.length) {
    adicionarFotosAoRascunho(imagens);
    msg("bot", `Adicionei ${imagens.length > 1 ? "as fotos" : "a foto"} ao anúncio ✓` + cartaoPrevia(chat.rascunho));
    if (!texto) return repetirPergunta();
  }
  if (texto) return ajustar(texto);
}

function adicionarFotosAoRascunho(imagens) {
  chat.rascunho.fotos = [...(chat.rascunho.fotos ?? []), ...imagens];
}

async function criar(imagens, texto) {
  chat.etapa = "ocupado";
  const t = digitando("lendo o anúncio");
  try {
    let produto, mensagem = "", faltando = [];
    try {
      const r = await assistenteCriar({ link: chat.link, imagens, texto });
      produto = r.produto;
      mensagem = r.campos?.mensagem ?? "";
      faltando = r.campos?.faltando ?? [];
    } catch (errIA) {
      // Sem IA: tenta só o Mercado Livre
      if (modoDemo) throw errIA;
      try {
        produto = await importarDoMercadoLivre(chat.link);
        produto.fotos = [...(produto.fotos ?? []), ...imagens];
        mensagem = "Puxei os dados do Mercado Livre.";
      } catch {
        throw errIA;
      }
    }
    pararDigitando(t);
    chat.pendentes = [];
    chat.textoPendente = "";
    chat.rascunho = { ...produto, link_ml: chat.link, tipo: "achadinho", link_amazon: null, link_shopee: null, link_tiktok: null };
    msg("bot",
      `${esc(mensagem || "Montei o anúncio:")}` + cartaoPrevia(chat.rascunho) +
      (faltando.length ? `<p class="chat__falta">Faltou: ${faltando.map(esc).join(", ")}</p>` : ""));
    if (!chat.rascunho.fotos?.length) {
      chat.etapa = "revisao";
      return msg("bot", "Não achei nenhuma foto. Me manda uma foto do produto (ou um print) aqui no chat 📎");
    }
    if (!chat.rascunho.preco) {
      chat.etapa = "preco";
      return msg("bot", "Qual é o <strong>preço agora</strong>? (ex.: 89,90)");
    }
    perguntarTipo();
  } catch (err) {
    pararDigitando(t);
    chat.etapa = "link";
    if (imagens.length) chat.pendentes = imagens;
    msg("bot",
      `Não consegui montar sozinho: ${esc(err.message)}<br><br>` +
      (imagens.length ? "Você pode preencher os dados num formulário rapidinho." : "Me manda um <strong>print do anúncio</strong>, ou toque no 🎤 e me fala o nome do produto e o preço, que eu tento de novo."),
      [{ texto: "preencher eu mesma", acao: "manual" }]);
  }
}

async function ajustar(pedido) {
  const etapaAntes = chat.etapa;
  chat.etapa = "ocupado";
  const t = digitando("ajustando");
  try {
    const { campos } = await assistenteAjustar(chat.rascunho, pedido);
    pararDigitando(t);
    for (const k of ["titulo", "descricao", "preco", "preco_original", "avaliacao_media", "avaliacao_total", "categoria"]) {
      if (campos[k] !== undefined) chat.rascunho[k] = campos[k];
    }
    if (Array.isArray(campos.tags) && campos.tags.length) chat.rascunho.tags = campos.tags;
    chat.etapa = etapaAntes;
    msg("bot", esc(campos.mensagem || "Pronto, ajustei.") + cartaoPrevia(chat.rascunho));
  } catch (err) {
    pararDigitando(t);
    chat.etapa = etapaAntes;
    msg("bot", esc(err.message));
  }
  repetirPergunta();
}

function perguntarTipo() {
  chat.etapa = "tipo";
  msg("bot", "Que tipo de oferta é?", [
    { texto: ROTULO_TIPO.dia, acao: "tipo:dia" },
    { texto: ROTULO_TIPO.semana, acao: "tipo:semana" },
    { texto: ROTULO_TIPO.achadinho, acao: "tipo:achadinho" },
  ]);
}

function perguntarOutros() {
  chat.etapa = "outros";
  msg("bot", "<strong>Gey, esse produto tem em mais canais de venda?</strong>", [
    { texto: "sim", acao: "outros:sim", principal: true },
    { texto: "não", acao: "outros:nao" },
  ]);
}

function confirmar() {
  chat.etapa = "confirmar";
  msg("bot",
    "Ficou assim 👇" + cartaoPrevia(chat.rascunho, { comBotoes: true }) +
    `<p class="chat__dica">Quer mudar algo? É só escrever, por exemplo: “troca o título para…” ou “o preço é 79,90”.</p>`,
    [
      { texto: "publicar na vitrine", acao: "publicar", principal: true },
      { texto: "editar detalhes", acao: "editar" },
      { texto: "descartar", acao: "descartar" },
    ]);
}

function repetirPergunta() {
  if (chat.etapa === "tipo") return perguntarTipo();
  if (chat.etapa === "outros") return perguntarOutros();
  if (chat.etapa === "preco") return msg("bot", "Qual é o <strong>preço agora</strong>? (ex.: 89,90)");
  if (chat.etapa === "links") return msg("bot", "Pode colar os outros links ou tocar em <strong>pronto</strong>.", [{ texto: "pronto", acao: "pronto", principal: true }]);
  if (chat.etapa === "confirmar") return confirmar();
  if (chat.etapa === "revisao" && chat.rascunho?.fotos?.length) {
    return chat.rascunho.preco ? perguntarTipo() : ((chat.etapa = "preco"), msg("bot", "Qual é o <strong>preço agora</strong>? (ex.: 89,90)"));
  }
}

async function acao(a) {
  if (a.startsWith("tipo:")) {
    chat.rascunho.tipo = a.slice(5);
    return perguntarOutros();
  }
  if (a === "outros:sim") {
    chat.etapa = "links";
    return msg("bot", "Cola aqui os links (<strong>Amazon</strong>, <strong>Shopee</strong> ou <strong>TikTok</strong>). Pode mandar todos de uma vez, eu separo cada um no botão certo.");
  }
  if (a === "outros:nao" || a === "pronto") return confirmar();
  if (a === "continuar") return repetirPergunta();
  if (a === "trocar-link") {
    const link = chat.proximoLink;
    chatInicio();
    chat.link = link;
    return criar([], "");
  }
  if (a === "manual") {
    abrirRascunho({ link_ml: chat.link, tipo: "achadinho", fotos: chat.pendentes }, { origem: "manual" });
    return;
  }
  if (a === "editar") {
    abrirRascunho(chat.rascunho, { origem: "ml" });
    return;
  }
  if (a === "descartar") {
    msg("bot", "Descartado. Quando quiser, manda o próximo link ✦");
    chat.rascunho = null;
    chat.link = null;
    chat.etapa = "link";
    return;
  }
  if (a === "novo") return chatInicio();
  if (a === "publicar") {
    const p = chat.rascunho;
    if (!p.fotos?.length) return msg("bot", "Falta uma foto. Me manda uma aqui 📎");
    if (!p.titulo) return ajustarFaltando("Qual é o título do produto?");
    if (!p.preco) {
      chat.etapa = "preco";
      return msg("bot", "Falta o preço. Qual é o <strong>preço agora</strong>?");
    }
    chat.etapa = "ocupado";
    const t = digitando("publicando");
    try {
      await salvarProduto({ ...p, disponivel: p.disponivel ?? true, expira_em: expiracaoPara(p.tipo) });
      pararDigitando(t);
      msg("bot", `Publicado na vitrine ✦ <a href="./" target="_blank">ver a vitrine ↗</a><br><br>Manda o próximo link quando quiser.`);
      chat.rascunho = null;
      chat.link = null;
      chat.etapa = "link";
      await carregarLista();
    } catch (err) {
      pararDigitando(t);
      chat.etapa = "confirmar";
      msg("bot", `Não consegui publicar: ${esc(err.message)}`, [{ texto: "tentar de novo", acao: "publicar", principal: true }]);
    }
  }
}

function ajustarFaltando(pergunta) {
  chat.etapa = "confirmar";
  msg("bot", pergunta + " (é só escrever aqui)");
}


// ---------- voz (ditado pelo navegador, em português) ----------
const Reconhecimento = window.SpeechRecognition || window.webkitSpeechRecognition;
let ouvinte = null;
let textoAntesDeFalar = "";

function pararDeOuvir() {
  if (ouvinte) ouvinte.stop();
}

if (Reconhecimento) {
  $("#chat-mic").hidden = false;
  $("#chat-mic").addEventListener("click", () => {
    if (ouvinte) return pararDeOuvir();
    ouvinte = new Reconhecimento();
    ouvinte.lang = "pt-BR";
    ouvinte.continuous = true;
    ouvinte.interimResults = true;
    textoAntesDeFalar = caixa.value ? caixa.value.trimEnd() + " " : "";
    ouvinte.onresult = (ev) => {
      let falado = "";
      for (const r of ev.results) falado += r[0].transcript;
      caixa.value = textoAntesDeFalar + falado;
      caixa.dispatchEvent(new Event("input"));
    };
    ouvinte.onerror = (ev) => {
      if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
        toast("Libere o microfone para este site nas configurações do navegador.");
      } else if (ev.error !== "no-speech" && ev.error !== "aborted") {
        toast("Não consegui ouvir agora. Tente de novo.");
      }
    };
    ouvinte.onend = () => {
      ouvinte = null;
      $("#chat-mic").classList.remove("gravando");
      $("#chat-ouvindo").hidden = true;
      caixa.focus();
    };
    ouvinte.start();
    $("#chat-mic").classList.add("gravando");
    $("#chat-ouvindo").hidden = false;
  });
}
