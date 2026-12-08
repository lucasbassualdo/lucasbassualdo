import {
  modoDemo, resetarDemo, sessaoAtual, entrar, sair,
  listarTodos, salvarProduto, atualizarCampos, excluirProduto, enviarFoto,
  assistenteCriar, assistenteAjustar, assistenteGerenciar, avisoFotos,
  listarCategorias, salvarCategoria, renomearCategoria, excluirCategoria, reordenarCategorias, categoriasDeFabrica,
  listarFila, adicionarFila, atualizarFila, removerFila, filaLocal, lerAjuste, salvarAjuste, lerDash, faltaSetupMetricas } from "../../dados.js?v=1c66140411";
import {
  LOJAS, TIPOS, CAMPANHA, LEITURA_AUTOMATICA_ML, linkValido, dinheiro, desconto, esc, quando, expiracaoPara, milhar, semAcento,
  campanhaAtiva, naCampanha,
} from "../../comum.js?v=1c66140411";
import { pareceGestao, interpretarLocal, acharProdutos, descreverMudancas, alteracoesVazias } from "../../gestor.js?v=1c66140411";

const $ = (s) => document.querySelector(s);
// De qual loja é o link (Mercado Livre, Amazon, Shopee ou TikTok Shop)?
const lojaDoLink = (u) => LOJAS.find((l) => linkValido(u, l)) ?? null;
const LINKS_VAZIOS = Object.fromEntries(LOJAS.map((l) => [l.chave, null]));
const nomeComArtigo = (l) => (l.id === "ml" || l.id === "tiktok" ? `no ${l.nome}` : `na ${l.nome}`);

let rascunho = null;   // produto em edição
let todos = [];
let categorias = [];   // ativas e inativas, na ordem da vitrine
let avisouFotos = false;

function avisarFotos() {
  if (avisoFotos && !avisouFotos) {
    avisouFotos = true;
    toast(avisoFotos);
  }
}

function nomesCategorias() {
  return categorias.filter((c) => c.ativa !== false).map((c) => c.nome);
}
function categoriaValida(nome) {
  return !!nome && nomesCategorias().some((c) => semAcento(c) === semAcento(nome));
}
function nomeOficial(nome) {
  return nomesCategorias().find((c) => semAcento(c) === semAcento(nome)) ?? nome;
}
function comCampanha(tags, sim) {
  const sem = (tags ?? []).filter((t) => semAcento(t) !== CAMPANHA.tag);
  return sim ? [...sem, CAMPANHA.tag] : sem;
}

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(t._timer);
  t._timer = setTimeout(() => (t.hidden = true), 3200);
}

// ---------- telas ----------
// Imagens do site guardadas como "img/..." são relativas à raiz (vitrine); o painel fica em /acesso/painel/.
const daRaiz = (u) => (u && !/^([a-z]+:|\/)/i.test(u) ? `../../${u}` : u);

// Aberto pelo botão "Mandar pra Genally" numa janelinha: só salva na fila e fecha.
const modoRapido = new URLSearchParams(location.search).has("rapido") && /^#coletar=/.test(location.hash);
function rapido(icone, titulo, texto = "") {
  $("#rapido").hidden = false;
  $("#rapido-icone").textContent = icone;
  $("#rapido-titulo").textContent = titulo;
  $("#rapido-texto").textContent = texto;
}
function fecharRapido(titulo, texto) {
  rapido("✓", titulo, texto);
  setTimeout(() => {
    window.close();
    // se o navegador não deixar fechar, explica e oferece o painel
    setTimeout(() => {
      rapido("✓", titulo, "Pode fechar esta aba e voltar pra loja.");
      $("#rapido-painel").hidden = false;
    }, 400);
  }, 1100);
}
$("#rapido-painel").addEventListener("click", () => {
  $("#rapido").hidden = true;
  history.replaceState(null, "", location.pathname);
});

// Mini dash no topo: números de hoje e da semana, com botão para o relatório completo
async function carregarMiniDash() {
  const caixa = $("#mini-dash");
  const botao = `<a class="p-botao p-mini-dash__dash" href="dash/">📊 Dash <span aria-hidden="true">→</span></a>`;
  try {
    const r = (await lerDash(1)).resumo;
    const n = (v) => Number(v || 0).toLocaleString("pt-BR");
    const bloco = (rotulo, x) => `<div class="p-mini-dash__bloco"><span class="p-mini-dash__rotulo">${rotulo}</span>
      <div class="p-mini-dash__nums"><span><strong>${n(x.visitantes)}</strong>visitantes</span><span><strong>${n(x.acessos)}</strong>acessos</span><span><strong>${n(x.cliques)}</strong>cliques nas lojas</span></div></div>`;
    caixa.innerHTML = bloco("Hoje", r.hoje) + `<span class="p-mini-dash__sep"></span>` + bloco("Esta semana", r.semana) + botao;
  } catch (e) {
    console.warn("mini dash:", e);
    caixa.innerHTML = `<p class="p-mini-dash__aviso">${faltaSetupMetricas(e) ? "Ligue as métricas da loja para ver visitas e cliques aqui." : "Não consegui carregar os números agora."}</p>` + botao;
  }
  caixa.hidden = false;
}

async function iniciar() {
  if (modoRapido) rapido("✦", "Mandando pra fila…");
  $("#aviso-demo").hidden = !modoDemo;
  const user = await sessaoAtual();
  $("#tela-login").hidden = !!user;
  if (modoRapido && !user) {
    $("#rapido").hidden = true;
    $("#erro-login").textContent = "Entre uma vez neste navegador. Depois disso o botão manda direto, sem sair da loja.";
  }
  $("#tela-painel").hidden = !user;
  $("#sair").hidden = !user || modoDemo;
  $("#link-dash").hidden = !user;
  if (user) {
    chatInicio();
    if (!modoRapido) carregarMiniDash();
    if (modoRapido) {
      // janelinha: salva primeiro (rápido) e só depois carrega o resto
      await carregarAfiliado();
      await receberColetados();
      await Promise.all([carregarLista(), carregarCategorias()]);
    } else {
      await Promise.all([carregarLista(), carregarCategorias(), carregarAfiliado()]);
      renderLista(); // de novo, já com os códigos de afiliado (para o aviso de links)
      await receberColetados();
    }
    montarBookmarklet();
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

// ---------- fila: produtos do botão "Mandar pra Genally" ----------
let fila = [];

// O link parece de afiliado? true / false / null (não dá pra saber)
function ehAfiliado(link, lojaId) {
  if (!link) return false;
  if (lojaId === "ml") return /meli\.la\/|mercadoli(vre|bre)\.com(\.br)?\/sec\/|[?&]matt_(word|tool)=/i.test(link);
  if (lojaId === "amazon") return /amzn\.to\/|(^|\/\/)a\.co\/|[?&]tag=[\w-]+/i.test(link);
  if (lojaId === "shopee") return /s\.shopee\.com\.br\/|shp\.ee\/|[?&](af_[a-z_]+|utm_source=an_)/i.test(link);
  return null;
}

// ---------- link de afiliado automático (Amazon: tag; Mercado Livre: matt_word/matt_tool) ----------
let afiliado = { amazon_tag: "", ml_word: "", ml_tool: "" };
async function carregarAfiliado() {
  try { afiliado = { ...afiliado, ...((await lerAjuste("afiliados")) ?? {}) }; } catch { /* sem ajustes ainda */ }
}
// Devolve o link de afiliado montado com os códigos da Gey, ou null se não der.
function linkAfiliado(link, lojaId) {
  let u;
  try { u = new URL(link); } catch { return null; }
  if (ehAfiliado(link, lojaId)) return link;
  if (lojaId === "amazon" && afiliado.amazon_tag) {
    const asin = u.pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})/i)?.[1];
    if (asin) return `https://${u.hostname}/dp/${asin.toUpperCase()}?tag=${encodeURIComponent(afiliado.amazon_tag)}`;
    u.searchParams.set("tag", afiliado.amazon_tag);
    return u.toString();
  }
  if (lojaId === "ml" && afiliado.ml_word && afiliado.ml_tool) {
    u.hash = "";
    u.searchParams.set("matt_word", afiliado.ml_word);
    u.searchParams.set("matt_tool", afiliado.ml_tool);
    return u.toString();
  }
  return null;
}
function lerCodigosML(texto) {
  try {
    const u = new URL(texto.trim());
    return { ml_word: u.searchParams.get("matt_word") ?? "", ml_tool: u.searchParams.get("matt_tool") ?? "" };
  } catch {
    return { ml_word: "", ml_tool: "" };
  }
}
$("#abrir-afiliado").addEventListener("click", () => {
  const f = $("#form-afiliado");
  f.hidden = !f.hidden;
  $("#af-amazon").value = afiliado.amazon_tag;
  $("#af-ml").value = "";
  $("#af-ml-lido").textContent = afiliado.ml_word ? `Mercado Livre configurado ✓ (matt_word ${afiliado.ml_word}, matt_tool ${afiliado.ml_tool})` : "";
});
$("#af-ml").addEventListener("input", () => {
  const c = lerCodigosML($("#af-ml").value);
  $("#af-ml-lido").textContent = !$("#af-ml").value.trim() ? ""
    : c.ml_word && c.ml_tool ? `Achei: matt_word ${c.ml_word}, matt_tool ${c.ml_tool} ✓`
    : /meli\.la/.test($("#af-ml").value) ? "Esse é o link curto (meli.la). Abra ele no navegador e copie o endereço longo que aparecer."
    : "Não achei matt_word e matt_tool nesse link.";
});
$("#form-afiliado").addEventListener("submit", async (e) => {
  e.preventDefault();
  const tag = $("#af-amazon").value.trim().replace(/^tag=/, "");
  if (tag && !/^[\w-]{3,40}$/.test(tag)) return toast("O ID de rastreamento da Amazon parece estranho (ex.: genally-20).");
  const ml = $("#af-ml").value.trim() ? lerCodigosML($("#af-ml").value) : { ml_word: afiliado.ml_word, ml_tool: afiliado.ml_tool };
  if ($("#af-ml").value.trim() && !(ml.ml_word && ml.ml_tool)) return toast("No link do Mercado Livre faltam matt_word e matt_tool.");
  afiliado = { amazon_tag: tag, ...ml };
  try {
    await salvarAjuste("afiliados", afiliado);
    $("#form-afiliado").hidden = true;
    toast("Códigos salvos ✦ Os próximos links já viram link de afiliado.");
    // converte o que já está na fila
    for (const f of fila) {
      const novo = f.link && linkAfiliado(f.link, f.loja);
      if (novo && novo !== f.link) { f.link = novo; f.link_auto = true; await atualizarFila(f.id, f).catch(() => {}); }
    }
    renderFila();
    renderLista();
  } catch (err) {
    toast(err.message);
  }
});

// Lê o pacote que o favorito mandou no endereço (#coletar=...) e põe na fila.
function lerPacote() {
  const m = location.hash.match(/^#coletar=([\w-]+)/);
  if (!m) return null;
  history.replaceState(null, "", location.pathname);
  try {
    const b64 = m[1].replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64 + "===".slice((b64.length + 3) % 4));
    const d = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    const loja = LOJAS.find((l) => l.id === d.loja);
    if (!loja || typeof d.titulo !== "string" || !d.titulo.trim()) return null;
    const n = (v) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);
    const pacote = {
      loja: loja.id,
      link: typeof d.link === "string" && /^https:\/\//.test(d.link) ? d.link.slice(0, 2000) : null,
      link_original: typeof d.link === "string" ? d.link.slice(0, 2000) : null,
      titulo: d.titulo.trim().slice(0, 160),
      descricao: typeof d.descricao === "string" ? d.descricao.trim().slice(0, 1500) || null : null,
      preco: n(d.preco),
      preco_original: n(d.preco_original),
      avaliacao_media: n(d.avaliacao_media) && d.avaliacao_media <= 5 ? d.avaliacao_media : null,
      avaliacao_total: n(d.avaliacao_total) ? Math.round(d.avaliacao_total) : null,
      fotos: (Array.isArray(d.fotos) ? d.fotos : []).filter((u) => typeof u === "string" && /^https:\/\//.test(u)).slice(0, 8),
      trilha: (Array.isArray(d.trilha) ? d.trilha : []).filter((t) => typeof t === "string").slice(0, 6),
      recebido_em: new Date().toISOString(),
    };
    const af = pacote.link && linkAfiliado(pacote.link, pacote.loja);
    if (af && af !== pacote.link) { pacote.link = af; pacote.link_auto = true; }
    return pacote;
  } catch {
    return null;
  }
}

async function receberColetados() {
  const rapidoAgora = modoRapido && !receberColetados.usado;
  receberColetados.usado = true;
  if (rapidoAgora) rapido("✦", "Mandando pra fila…");
  const novo = lerPacote();
  if (novo) {
    // não duplica o mesmo produto na fila
    const atual = await listarFila().catch(() => []);
    if (atual.some((x) => x.link_original && x.link_original === novo.link_original)) {
      toast("Esse produto já está na fila ✓");
      if (rapidoAgora) fecharRapido("Já estava na fila", novo.titulo);
    } else {
      try {
        await adicionarFila(novo);
        toast(`“${novo.titulo.slice(0, 40)}” entrou na fila ✦`);
        if (rapidoAgora) fecharRapido("Entrou na fila ✦", novo.titulo + (novo.link_auto ? " · link de afiliado pronto" : ""));
      } catch (err) {
        toast("Não consegui guardar na fila: " + err.message);
        if (rapidoAgora) { rapido("!", "Não consegui guardar na fila", err.message); $("#rapido-painel").hidden = false; }
      }
    }
  } else if (rapidoAgora) {
    rapido("!", "Não recebi o produto", "Abra a página do produto e toque no botão de novo.");
    $("#rapido-painel").hidden = false;
  }
  await carregarFila();
}

window.addEventListener("hashchange", () => {
  if (/^#coletar=/.test(location.hash) && !$("#tela-painel").hidden) receberColetados();
});

async function carregarFila() {
  try {
    fila = await listarFila();
  } catch (err) {
    fila = [];
    $("#fila-lista").innerHTML = `<li class="p-erro">Não consegui carregar a fila: ${esc(err.message)}</li>`;
  }
  renderFila();
}

function renderFila() {
  $("#aviso-fila-local").hidden = !(filaLocal && !modoDemo);
  $("#fila-n").textContent = fila.length ? `(${fila.length})` : "";
  $("#fila").classList.toggle("p-fila--vazia", !fila.length);
  $("#fila-lista").innerHTML = fila.length
    ? fila.map((f) => {
        const loja = LOJAS.find((l) => l.id === f.loja) ?? LOJAS[0];
        const af = ehAfiliado(f.link, loja.id);
        return `
        <li class="p-fila__item" data-fila="${esc(f.id)}">
          <img src="${esc(f.fotos?.[0] ?? "")}" alt="">
          <div class="p-fila__info">
            <p class="p-item__titulo">${esc(f.titulo)}</p>
            <p class="p-item__meta"><span class="ponto ponto--${loja.id}"></span> ${esc(loja.nome)} · ${f.preco ? dinheiro(f.preco) : "sem preço"}${f.preco_original ? ` <s>${dinheiro(f.preco_original)}</s>` : ""} · ${f.fotos?.length ?? 0} foto(s)</p>
            <label class="p-fila__link">
              <span>link do botão “${esc(loja.botao)}” <small class="${af === false ? "p-fila__alerta" : af ? "p-fila__ok" : ""}">${af === false ? "⚠ link normal: cole o seu link de afiliado" : af ? (f.link_auto ? "✓ link de afiliado gerado com seus códigos" : "✓ link de afiliado") : "confira se é o seu link de afiliado"}</small></span>
              <input type="url" value="${esc(f.link ?? "")}" data-fila-link="${esc(f.id)}" placeholder="cole aqui o seu link de afiliado">
            </label>
          </div>
          <div class="p-fila__acoes">
            <button type="button" class="p-botao p-botao--mini" data-fila-acao="revisar">revisar e publicar</button>
            <button type="button" class="p-botao p-botao--leve p-botao--mini" data-fila-acao="descartar">descartar</button>
          </div>
        </li>`;
      }).join("")
    : `<li class="p-dica">Nada esperando. Use o botão <strong>✦ Mandar pra Genally</strong> na página do produto para mandar produtos pra cá.</li>`;
}

// Troca do link (afiliado) direto na fila: salva ao sair do campo.
$("#fila-lista").addEventListener("change", async (e) => {
  const campo = e.target.closest("[data-fila-link]");
  if (!campo) return;
  const f = fila.find((x) => x.id === campo.dataset.filaLink);
  const v = campo.value.trim();
  const loja = LOJAS.find((l) => l.id === f.loja);
  const outra = v ? lojaDoLink(v) : null;
  if (v && !outra) return toast("Esse link não é de nenhuma das lojas. Confira e cole de novo.");
  if (outra && outra.id !== loja.id) {
    if (!confirm(`Esse link é ${nomeComArtigo(outra)}, e o produto veio ${nomeComArtigo(loja)}. Trocar o botão para ${outra.nome}?`)) return renderFila();
    f.loja = outra.id;
  }
  f.link = v ? linkAfiliado(v, f.loja) ?? v : null;
  f.link_auto = Boolean(v) && f.link !== v;
  try {
    await atualizarFila(f.id, f);
    toast("Link salvo ✓");
  } catch (err) {
    toast(err.message);
  }
  renderFila();
});

$("#fila-lista").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-fila-acao]");
  if (!b) return;
  const f = fila.find((x) => x.id === b.closest("[data-fila]").dataset.fila);
  if (!f) return;
  if (b.dataset.filaAcao === "descartar") {
    if (!confirm(`Tirar “${f.titulo}” da fila?`)) return;
    await removerFila(f.id).catch((err) => toast(err.message));
    return carregarFila();
  }
  // revisar: abre o formulário já preenchido
  const loja = LOJAS.find((l) => l.id === f.loja) ?? LOJAS[0];
  const texto = semAcento(`${(f.trilha ?? []).join(" ")} ${f.titulo}`);
  const sugerida = nomesCategorias().find((c) => texto.includes(semAcento(c))) ?? null;
  abrirRascunho({
    ...LINKS_VAZIOS, [loja.chave]: f.link,
    titulo: f.titulo, descricao: f.descricao, preco: f.preco, preco_original: f.preco_original,
    avaliacao_media: f.avaliacao_media, avaliacao_total: f.avaliacao_total,
    fotos: f.fotos ?? [], categoria: sugerida, tags: [], tipo: "achadinho", disponivel: true, ativo: true,
    _filaId: f.id,
  }, { origem: "fila" });
});

// Monta o favorito a partir de coletor.js, apontando para este painel.
// Fica pronto assim que o painel abre: no iPhone, copiar só funciona na hora do toque (sem esperar download).
let codigoBookmarklet = "";
async function montarBookmarklet() {
  if (codigoBookmarklet) return;
  try {
    // endereço da pasta do painel (https://genally.com.br/acesso/painel/), aberto com ou sem "/" ou "index.html"
    const painel = new URL("./", location.origin + location.pathname.replace(/\/painel$/, "/painel/")).href;
    const fonte = await (await fetch(new URL("coletor.js", painel), { cache: "no-cache" })).text();
    const limpo = fonte
      .replace(/^\s*\/\/.*$/gm, "")   // comentários de linha inteira
      .split("\n").map((l) => l.trim()).filter(Boolean).join("\n");
    codigoBookmarklet = "javascript:" + encodeURIComponent(limpo.replace('"__PAINEL__"', JSON.stringify(painel)));
    $("#bookmarklet").href = codigoBookmarklet;
    $("#codigo-bookmarklet").value = codigoBookmarklet;
  } catch (err) {
    toast("Não consegui montar o botão: " + err.message);
  }
}

const ehIphone = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const ehAndroid = /Android/i.test(navigator.userAgent);
function ordenarPassos() {
  const caixa = $("#instalar");
  const ordem = ehIphone ? ["iphone", "android", "pc"] : ehAndroid ? ["android", "iphone", "pc"] : ["pc", "iphone", "android"];
  const ref = $("#codigo-bookmarklet");
  for (const id of ordem) caixa.insertBefore($(`#passos-${id}`), ref);
}

$("#abrir-instalar").addEventListener("click", async () => {
  $("#instalar").hidden = !$("#instalar").hidden;
  if (!$("#instalar").hidden) {
    ordenarPassos();
    await montarBookmarklet();
  }
});
$("#bookmarklet").addEventListener("click", (e) => {
  e.preventDefault();
  toast("Arraste o botão para a barra de favoritos (no celular, use “copiar código”).");
});
document.querySelectorAll("[data-copiar-bookmarklet]").forEach((b) => b.addEventListener("click", async () => {
  if (!codigoBookmarklet) await montarBookmarklet();
  try {
    await navigator.clipboard.writeText(codigoBookmarklet);
    toast("Código copiado ✓ Agora siga o próximo passo.");
  } catch {
    // sem permissão de copiar: mostra o código selecionado para copiar à mão
    const t = $("#codigo-bookmarklet");
    t.hidden = false;
    t.focus();
    t.select();
    t.setSelectionRange(0, t.value.length);
    toast("Toque e segure no código abaixo e escolha Copiar.");
  }
}));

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
      avisarFotos();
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
    origem === "fila" ? "Veio do botão “Mandar pra Genally”. Confira os dados, escolha a categoria e cole o seu link de afiliado no botão da loja."
    : origem === "ml" ? "Confira os dados e ajuste o que quiser."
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

  for (const l of LOJAS) {
    const campo = $(`#link-${l.id}`);
    campo.value = p[l.chave] ?? "";
    campo.classList.remove("invalido");
    campo.classList.toggle("p-link-alerta", Boolean(p[l.chave]) && ehAfiliado(p[l.chave], l.id) === false);
  }
  catEscolhida = p.categoria ? (categoriaValida(p.categoria) ? nomeOficial(p.categoria) : p.categoria) : "";
  $("#form-cat-rapida").hidden = true;
  renderEscolhaCategoria();
  $("#campo-campanha").checked = naCampanha(p);
  $("#linha-campanha").hidden = !campanhaAtiva() && !naCampanha(p);
  $("#campo-tags").value = (p.tags ?? []).filter((t) => semAcento(t) !== CAMPANHA.tag).join(", ");
  $("#erro-publicar").textContent = "";

  $("#passo-link").hidden = true;
  $("#passo-oferta").hidden = false;
  $("#passo-oferta").scrollIntoView({ behavior: "smooth", block: "start" });
}

// ---------- categoria no formulário: botões + criar nova ----------
let catEscolhida = "";

function renderEscolhaCategoria() {
  const nomes = nomesCategorias();
  const extra = catEscolhida && !nomes.includes(catEscolhida) ? [catEscolhida] : [];
  $("#campo-categoria").innerHTML =
    [...nomes, ...extra].map((c) =>
      `<button type="button" role="radio" aria-checked="${c === catEscolhida}" class="${c === catEscolhida ? "ativo" : ""}" data-escolher-cat="${esc(c)}">${esc(c)}</button>`).join("") +
    `<button type="button" class="p-escolha-cat__nova" data-escolher-cat="+">+ nova categoria</button>`;
}

$("#campo-categoria").addEventListener("click", (e) => {
  const b = e.target.closest("[data-escolher-cat]");
  if (!b) return;
  if (b.dataset.escolherCat === "+") {
    $("#form-cat-rapida").hidden = false;
    $("#cat-rapida").focus();
    return;
  }
  catEscolhida = b.dataset.escolherCat;
  renderEscolhaCategoria();
});

// Cria a categoria na tabela (aparece no menu da vitrine) e devolve o nome oficial.
async function criarCategoria(nome) {
  nome = nome.trim().replace(/\s+/g, " ");
  if (!nome) throw new Error("Escreve o nome da categoria.");
  if (categoriaValida(nome)) return nomeOficial(nome);
  const ordem = (categorias.at(-1)?.ordem ?? 0) + 10;
  await salvarCategoria({ nome, ordem, ativa: true, imagem: null });
  await carregarCategorias();
  return nomeOficial(nome);
}

$("#form-cat-rapida").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    catEscolhida = await criarCategoria($("#cat-rapida").value);
    $("#cat-rapida").value = "";
    $("#form-cat-rapida").hidden = true;
    renderEscolhaCategoria();
    toast(`Categoria “${catEscolhida}” criada ✦`);
  } catch (err) {
    toast(err.message);
  }
});

document.querySelectorAll(".p-outros input[type=url]").forEach((campo) =>
  campo.addEventListener("input", () => {
    const l = LOJAS.find((x) => campo.id === `link-${x.id}`);
    campo.classList.toggle("p-link-alerta", Boolean(campo.value.trim()) && ehAfiliado(campo.value.trim(), l.id) === false);
  }),
);
// Colou o link na loja errada? Move sozinho para o campo da loja certa.
document.querySelectorAll(".p-outros input[type=url]").forEach((campo) =>
  campo.addEventListener("change", () => {
    const v = campo.value.trim();
    const loja = v && lojaDoLink(v);
    if (!loja || `link-${loja.id}` === campo.id) return;
    const certo = $(`#link-${loja.id}`);
    if (!certo.value.trim()) {
      certo.value = v;
      campo.value = "";
      toast(`Esse link é ${nomeComArtigo(loja)}: coloquei no campo certo ✓`);
    }
  }),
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

  const links = {};
  for (const l of LOJAS) {
    const campo = $(`#link-${l.id}`);
    const v = campo.value.trim();
    campo.classList.remove("invalido");
    if (v && !linkValido(v, l)) {
      campo.classList.add("invalido");
      const outra = lojaDoLink(v);
      $("#erro-publicar").textContent = outra
        ? `Esse link é ${nomeComArtigo(outra)}, não ${nomeComArtigo(l)}. Cole no campo “${outra.nome}”.`
        : `O link em “${l.nome}” não é ${nomeComArtigo(l)}. Confira e cole de novo.`;
      return;
    }
    links[l.chave] = v || null;
  }
  if (!Object.values(links).some(Boolean)) {
    $("#erro-publicar").textContent = "Cole pelo menos um link de compra (Mercado Livre, Amazon, Shopee ou TikTok Shop).";
    return;
  }
  const normais = LOJAS.filter((l) => links[l.chave] && ehAfiliado(links[l.chave], l.id) === false).map((l) => l.nome);
  if (normais.length && !confirm(`O link ${normais.join(" e ")} parece ser o link normal da loja, não o seu link de afiliado (sem ele você não ganha comissão).\n\nPublicar assim mesmo?`)) {
    $("#erro-publicar").textContent = `Cole o seu link de afiliado em: ${normais.join(", ")}.`;
    return;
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
    : !catEscolhida ? "Escolha a categoria (ou crie uma nova)."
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
    categoria: catEscolhida || null,
    tags: comCampanha($("#campo-tags").value.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean), $("#campo-campanha").checked),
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
    if (produto._filaId) await removerFila(produto._filaId).catch(() => {});
    fecharRascunho();
    await Promise.all([carregarLista(), carregarFila()]);
  } catch (err) {
    $("#erro-publicar").textContent = err.message;
  } finally {
    botao.disabled = false;
  }
});

// ---------- lista ----------
function situacao(p) {
  if (!p.disponivel) return `<span class="fora">saiu do ar na loja</span>`;
  if (!p.ativo) return `<span class="fora">pausado</span>`;
  if (p.expira_em && new Date(p.expira_em) < new Date()) return `<span class="fora">vencido em ${quando(p.expira_em)}</span>`;
  if (p.expira_em) return `no ar até ${quando(p.expira_em)}`;
  return "no ar";
}

function noAr(p) {
  return p.ativo && p.disponivel && (!p.expira_em || new Date(p.expira_em) > new Date());
}

// Seletor de categoria direto na lista: escolhe e já salva.
function seletorCategoria(p) {
  const nomes = nomesCategorias();
  const atual = categoriaValida(p.categoria) ? nomeOficial(p.categoria) : "";
  return `<select class="p-item__cat ${atual ? "" : "p-item__cat--vazia"}" data-cat-produto="${esc(p.id)}" aria-label="categoria de ${esc(p.titulo)}">
    ${atual ? "" : `<option value="" selected>escolher categoria…</option>`}
    ${nomes.map((n) => `<option ${n === atual ? "selected" : ""}>${esc(n)}</option>`).join("")}
  </select>`;
}

async function mudarCategoria(ids, nome) {
  for (const id of ids) await atualizarCampos(id, { categoria: nome });
  await carregarLista();
}

// ---------- revisão de links: botões que parecem não ser link de afiliado ----------
// TikTok Shop não entra: pelo endereço não dá pra saber se é de afiliado.
const linksSuspeitos = (p) => LOJAS.filter((l) => p[l.chave] && ehAfiliado(p[l.chave], l.id) === false);
let soSuspeitos = false;
function renderAvisoLinks() {
  const ruins = todos.filter((p) => linksSuspeitos(p).length);
  const aviso = $("#aviso-links");
  if (!ruins.length) soSuspeitos = false;
  aviso.hidden = !ruins.length;
  if (!ruins.length) return;
  const consertaveis = ruins.filter((p) => linksSuspeitos(p).some((l) => linkAfiliado(p[l.chave], l.id))).length;
  const nBotoes = ruins.reduce((n, p) => n + linksSuspeitos(p).length, 0);
  aviso.innerHTML = `<strong>⚠ ${ruins.length === 1 ? "1 produto tem" : `${ruins.length} produtos têm`} ${nBotoes === 1 ? "um botão" : `${nBotoes} botões`} com link que não parece ser de afiliado.</strong> Quem comprar por ele não gera comissão.
    <span class="p-aviso__acoes">
      <button type="button" class="p-botao p-botao--mini p-botao--leve" data-links="filtrar">${soSuspeitos ? "mostrar todos" : "mostrar só esses"}</button>
      ${consertaveis ? `<button type="button" class="p-botao p-botao--mini" data-links="corrigir">trocar pelo meu link de afiliado (${consertaveis})</button>` : ""}
    </span>
    ${consertaveis < ruins.length ? `<small>${consertaveis ? "Os outros" : "Esses"} precisam do link de afiliado colado à mão (toque em “editar”)${!afiliado.amazon_tag || !afiliado.ml_word ? ", ou salve seus códigos em “seus códigos de afiliado” lá em cima para a Amazon e o Mercado Livre serem trocados sozinhos" : ""}.</small>` : ""}`;
}
$("#aviso-links").addEventListener("click", async (e) => {
  const b = e.target.closest("button[data-links]");
  if (!b) return;
  if (b.dataset.links === "filtrar") {
    soSuspeitos = !soSuspeitos;
    renderLista();
    return;
  }
  b.disabled = true;
  let trocados = 0;
  try {
    for (const p of todos) {
      const campos = {};
      for (const l of linksSuspeitos(p)) {
        const novo = linkAfiliado(p[l.chave], l.id);
        if (novo && novo !== p[l.chave]) campos[l.chave] = novo;
      }
      if (Object.keys(campos).length) { await atualizarCampos(p.id, campos); trocados += Object.keys(campos).length; }
    }
    toast(trocados ? `${trocados === 1 ? "1 link trocado" : `${trocados} links trocados`} pelo seu link de afiliado ✦` : "Nada pra trocar");
  } catch (err) {
    toast(err.message);
  }
  await carregarLista();
});

function renderLista() {
  renderAvisoLinks();
  const termo = semAcento($("#filtro-lista").value);
  const lista = todos.filter((p) => (!termo || semAcento(p.titulo).includes(termo)) && (!soSuspeitos || linksSuspeitos(p).length));
  $("#lista").innerHTML = lista.length
    ? lista.map((p) => {
        const lojas = LOJAS.filter((l) => p[l.chave]).map((l) => l.nome).join(", ");
        const vencido = p.expira_em && new Date(p.expira_em) < new Date();
        return `
        <li class="p-item ${noAr(p) ? "" : "p-item--fora"}">
          <img src="${esc(p.fotos?.[0] ?? "")}" alt="">
          <div>
            <p class="p-item__titulo">${esc(p.titulo)}</p>
            ${linksSuspeitos(p).length ? `<p class="p-item__alerta">⚠ link sem afiliado: ${linksSuspeitos(p).map((l) => l.nome).join(", ")}</p>` : ""}
            <p class="p-item__meta">${naCampanha(p) ? `<span class="p-natal">${esc(CAMPANHA.nome)}</span> ` : ""}${TIPOS[p.tipo]?.nome} · ${seletorCategoria(p)} · ${dinheiro(p.preco)} · ${esc(lojas)} · ${situacao(p)}</p>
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
  if (categorias.length) renderCategorias();
}

$("#filtro-lista").addEventListener("input", renderLista);

$("#lista").addEventListener("change", async (e) => {
  const sel = e.target.closest("select[data-cat-produto]");
  if (!sel || !sel.value) return;
  try {
    await mudarCategoria([sel.dataset.catProduto], sel.value);
    toast(`Agora está em “${sel.value}” ✦`);
  } catch (err) {
    toast(err.message);
    renderLista();
  }
});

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

// ---------- categorias (a Gey gerencia a lista do menu da vitrine) ----------
async function carregarCategorias() {
  try {
    categorias = await listarCategorias({ todas: true });
  } catch (err) {
    $("#lista-cats").innerHTML = `<li class="p-erro">Não consegui carregar as categorias: ${esc(err.message)}</li>`;
    return;
  }
  renderCategorias();
  if (todos.length) renderLista();
}

function renderCategorias() {
  const contagem = new Map();
  for (const p of todos) if (p.categoria) contagem.set(p.categoria, (contagem.get(p.categoria) ?? 0) + 1);
  $("#aviso-cats").hidden = !categoriasDeFabrica;
  $("#lista-cats").innerHTML = categorias.map((c, i) => `
    <li class="p-cat ${c.ativa === false ? "p-cat--oculta" : ""}" data-id="${esc(c.id)}">
      <button type="button" class="p-cat__img" data-cat-acao="imagem" title="trocar imagem">
        ${c.imagem ? `<img src="${esc(daRaiz(c.imagem))}" alt="">` : `<span>${esc(c.nome.slice(0, 1))}</span>`}
      </button>
      <input class="p-cat__nome" value="${esc(c.nome)}" aria-label="nome da categoria" data-nome-original="${esc(c.nome)}">
      <button type="button" class="p-cat__n" data-cat-acao="produtos" aria-expanded="${catAberta === c.nome}">
        ${contagem.get(c.nome) ?? 0} ${(contagem.get(c.nome) ?? 0) === 1 ? "oferta" : "ofertas"} · <strong>${catAberta === c.nome ? "fechar" : "escolher produtos"}</strong>
      </button>
      <div class="p-cat__acoes">
        <button type="button" data-cat-acao="subir" ${i === 0 ? "disabled" : ""} aria-label="subir">↑</button>
        <button type="button" data-cat-acao="descer" ${i === categorias.length - 1 ? "disabled" : ""} aria-label="descer">↓</button>
        <button type="button" data-cat-acao="ocultar">${c.ativa === false ? "mostrar" : "ocultar"}</button>
        <button type="button" data-cat-acao="excluir">excluir</button>
      </div>
      ${catAberta === c.nome ? painelProdutos(c) : ""}
    </li>`).join("");
  const sem = todos.filter((p) => !categoriaValida(p.categoria)).length;
  $("#aviso-sem-cat").hidden = !sem;
  $("#aviso-sem-cat").innerHTML = sem
    ? `<strong>${sem} ${sem === 1 ? "oferta está" : "ofertas estão"} sem categoria</strong> e não ${sem === 1 ? "aparece" : "aparecem"} no menu da vitrine. Toque em “escolher produtos” na categoria certa e marque, ou escolha a categoria na lista “Na vitrine”.`
    : "";
}

// Lista de produtos para marcar quais entram na categoria aberta.
let catAberta = null;
function painelProdutos(c) {
  const lista = [...todos].sort((a, b) => (b.categoria === c.nome) - (a.categoria === c.nome) || (categoriaValida(a.categoria) - categoriaValida(b.categoria)));
  return `
    <div class="p-cat__painel">
      <p class="p-dica">Marque os produtos que entram em <strong>${esc(c.nome)}</strong> e toque em salvar. Cada produto fica em uma categoria só: marcar aqui tira ele da categoria antiga.</p>
      <input type="search" class="p-cat__busca" placeholder="procurar produto…" aria-label="procurar produto">
      ${lista.length ? `<ul class="p-cat__produtos">${lista.map((p) => `
        <li><label>
          <input type="checkbox" value="${esc(p.id)}" ${p.categoria === c.nome ? "checked" : ""}>
          <img src="${esc(p.fotos?.[0] ?? "")}" alt="">
          <span>${esc(p.titulo)}<small>${p.categoria === c.nome ? "nesta categoria" : categoriaValida(p.categoria) ? `está em ${esc(nomeOficial(p.categoria))}` : "sem categoria"}</small></span>
        </label></li>`).join("")}</ul>` : `<p class="p-dica">Ainda não tem produtos na vitrine.</p>`}
      <div class="p-cat__salvar">
        <button type="button" class="p-botao" data-cat-acao="salvar-produtos">salvar</button>
        <button type="button" class="p-botao p-botao--leve" data-cat-acao="produtos">cancelar</button>
      </div>
    </div>`;
}

async function acaoCategoria(fn, ok) {
  try {
    await fn();
    if (ok) toast(ok);
  } catch (err) {
    toast(err.message);
  }
  await carregarCategorias();
}

$("#lista-cats").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-cat-acao]");
  if (!b) return;
  const li = b.closest("li");
  const i = categorias.findIndex((c) => String(c.id) === li.dataset.id);
  const c = categorias[i];
  const acao = b.dataset.catAcao;
  if (acao === "produtos") {
    catAberta = catAberta === c.nome ? null : c.nome;
    return renderCategorias();
  }
  if (acao === "salvar-produtos") {
    const marcados = new Set([...li.querySelectorAll(".p-cat__produtos input:checked")].map((x) => x.value));
    const entram = todos.filter((p) => marcados.has(String(p.id)) && p.categoria !== c.nome).map((p) => p.id);
    const saem = todos.filter((p) => p.categoria === c.nome && !marcados.has(String(p.id))).map((p) => p.id);
    b.disabled = true;
    try {
      for (const id of entram) await atualizarCampos(id, { categoria: c.nome });
      for (const id of saem) await atualizarCampos(id, { categoria: null });
      catAberta = null;
      await carregarLista();
      toast(entram.length || saem.length ? `“${c.nome}” atualizada ✦` : "Nada mudou");
    } catch (err) {
      toast(err.message);
      b.disabled = false;
    }
    return;
  }
  if (acao === "subir" || acao === "descer") {
    const nova = [...categorias];
    const j = acao === "subir" ? i - 1 : i + 1;
    [nova[i], nova[j]] = [nova[j], nova[i]];
    return acaoCategoria(() => reordenarCategorias(nova));
  }
  if (acao === "ocultar") {
    return acaoCategoria(() => salvarCategoria({ ...c, ativa: c.ativa === false }), c.ativa === false ? "Categoria de volta no menu ✦" : "Categoria escondida do menu");
  }
  if (acao === "excluir") {
    const n = todos.filter((p) => p.categoria === c.nome).length;
    if (!confirm(`Excluir a categoria “${c.nome}”?${n ? `\n\n${n} oferta(s) continuam no ar, mas ficam sem aparecer no menu dessa categoria.` : ""}`)) return;
    return acaoCategoria(() => excluirCategoria(c), "Categoria excluída");
  }
  if (acao === "imagem") {
    const input = $("#input-img-cat");
    input.onchange = async () => {
      const arq = input.files[0];
      input.value = "";
      if (!arq) return;
      toast("enviando imagem…");
      await acaoCategoria(async () => salvarCategoria({ ...c, imagem: await enviarFoto(arq) }), "Imagem trocada ✦");
    };
    input.click();
  }
});

$("#lista-cats").addEventListener("input", (e) => {
  const busca = e.target.closest(".p-cat__busca");
  if (!busca) return;
  // filtra sem redesenhar, para não perder o que já foi marcado
  const termo = semAcento(busca.value);
  for (const item of busca.closest("li").querySelectorAll(".p-cat__produtos li")) {
    item.hidden = Boolean(termo) && !semAcento(item.textContent).includes(termo);
  }
});

$("#lista-cats").addEventListener("change", (e) => {
  const campo = e.target.closest(".p-cat__nome");
  if (!campo) return;
  const c = categorias.find((x) => String(x.id) === campo.closest("li").dataset.id);
  const novo = campo.value.trim();
  if (!novo || novo === c.nome) {
    campo.value = c.nome;
    return;
  }
  acaoCategoria(async () => {
    await renomearCategoria(c, novo);
    await carregarLista();
  }, `Agora se chama “${novo}” ✦`);
});

$("#form-nova-cat").addEventListener("submit", (e) => {
  e.preventDefault();
  const nome = $("#nova-cat").value.trim();
  if (!nome) return;
  const ordem = (categorias.at(-1)?.ordem ?? 0) + 10;
  acaoCategoria(async () => {
    await salvarCategoria({ nome, ordem, ativa: true, imagem: null });
    $("#nova-cat").value = "";
  }, `Categoria “${nome}” criada ✦`);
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
  feito: {},          // perguntas já respondidas: tipo, campanha, outros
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
      ? `<div class="chat__chips">${chips.map((c) => `<button type="button" data-chip="${esc(c.acao)}" class="${c.principal ? "principal" : ""}${c.ativo ? " ativo" : ""}${c.perigo ? " perigo" : ""}">${esc(c.texto)}</button>`).join("")}</div>`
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
        ${p.categoria || naCampanha(p) ? `<p class="chat__previa-nota">${esc(p.categoria ?? "")}${naCampanha(p) ? ` · <span class="p-natal">${esc(CAMPANHA.nome)}</span>` : ""}</p>` : ""}
        ${p.avaliacao_media ? `<p class="chat__previa-nota">★ ${String(p.avaliacao_media).replace(".", ",")} (${milhar(p.avaliacao_total ?? 0)})</p>` : ""}
        ${p.fotos?.length > 1 ? `<p class="chat__previa-nota">${p.fotos.length} fotos</p>` : ""}
        ${comBotoes ? `<div class="chat__previa-lojas">${lojas.map((l) => `<span class="comprar comprar--${l.id}">${l.botao}</span>`).join("")}</div>` : ""}
      </div>
    </div>`;
}

function chatInicio() {
  pararDeOuvir();
  Object.assign(chat, { etapa: "link", link: null, loja: null, rascunho: null, prints: [], pendentes: [], textoPendente: "", anexos: [], feito: {} });
  renderAnexos();
  $("#chat-mensagens").innerHTML = "";
  $("#erro-link").textContent = "";
  msg("bot", LEITURA_AUTOMATICA_ML
    ? "Oi, Gey! ✦ Me manda o <strong>link do produto</strong> (Mercado Livre, Amazon, Shopee ou TikTok Shop, pode ser o seu link de afiliado) que eu reconheço a loja, crio o botão certo e monto o anúncio pra você. Se quiser, anexa também um <strong>print</strong> 📎 ou fala no 🎤 o que sabe.<br><br>Também cuido dos anúncios que já estão no ar: é só pedir, por exemplo “muda o preço do vestido para 79,90”, “pausa a air fryer”, “coloca o fone no Natal”, “exclui a garrafa” ou “lista as promos do dia”."
    : "Oi, Gey! ✦ Pra montar o anúncio eu preciso de duas coisas:<br>1. o <strong>link do produto</strong> (Mercado Livre, Amazon, Shopee ou TikTok Shop: vira o botão de compra)<br>2. o <strong>print do anúncio</strong> 📎, ou uma foto do produto com o <strong>nome e o preço</strong> (pode escrever ou falar no 🎤)<br><br>Pode mandar tudo junto ou um de cada vez.<br><br>Também cuido dos anúncios que já estão no ar: é só pedir, por exemplo “muda o preço do vestido para 79,90”, “pausa a air fryer”, “coloca o fone no Natal”, “exclui a garrafa” ou “lista as promos do dia”.");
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
      avisarFotos();
    } catch (err) {
      chat.anexos.splice(chat.anexos.indexOf(marcador), 1);
      msg("bot", `Não consegui anexar <em>${esc(arq.name || "a imagem")}</em>: ${esc(err.message)}`);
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
  const linkLoja = chat.etapa === "links" ? null : urls.map((u) => ({ u, loja: lojaDoLink(u) })).find((x) => x.loja);
  const linkML = linkLoja?.u;

  // Link de qualquer loja: começa (ou recomeça) um anúncio, com o botão daquela loja
  if (linkML && (!chat.rascunho || chat.etapa === "link")) {
    chat.link = linkML;
    chat.loja = linkLoja.loja;
    const extra = [chat.textoPendente, texto.replace(linkML, "").trim()].filter(Boolean).join("\n");
    const fotos = [...chat.pendentes, ...imagens];
    // Sem leitura automática do link, só o link não basta: pede o print (ou foto + nome + preço) antes de chamar a IA.
    if (!LEITURA_AUTOMATICA_ML && !fotos.length && !extra) return pedirPrint();
    return criar(fotos, extra);
  }
  // Anúncio em andamento + link de outra loja: vira mais um botão (sem perguntar).
  if (linkML && chat.rascunho && !chat.rascunho[linkLoja.loja.chave]) {
    chat.rascunho[linkLoja.loja.chave] = linkAfiliado(linkML, linkLoja.loja.id) ?? linkML;
    msg("bot", `Botão <strong>“${esc(linkLoja.loja.botao)}”</strong> adicionado ✓`);
    if (!texto.replace(linkML, "").trim() && !imagens.length) return repetirPergunta();
  }
  if (linkML && chat.rascunho && chat.rascunho[linkLoja.loja.chave] && chat.rascunho[linkLoja.loja.chave] !== linkML) {
    chat.proximoLink = linkML;
    chat.proximaLoja = linkLoja.loja;
    return msg("bot", "Esse é outro produto? Posso descartar o anúncio atual e começar um novo com esse link.", [
      { texto: "começar novo com esse link", acao: "trocar-link", principal: true },
      { texto: "não, continuar este", acao: "continuar" },
    ]);
  }

  // Pedido sobre anúncios já publicados (editar, pausar, excluir, listar...)
  if (chat.etapa === "gestao-qual" && texto) return gerenciar(`${chat.gestaoTexto} ${texto}`, chat.gestaoImagens ?? []);
  if (!chat.rascunho && !chat.link && texto && pareceGestao(texto)) return gerenciar(texto, imagens);

  if (chat.etapa === "link") {
    if (chat.link && (imagens.length || texto)) return criar([...chat.pendentes, ...imagens], [chat.textoPendente, texto].filter(Boolean).join("\n"));
    if (imagens.length) chat.pendentes.push(...imagens);
    if (texto) chat.textoPendente = [chat.textoPendente, texto].filter(Boolean).join("\n");
    return msg("bot", imagens.length || texto
      ? "Recebi ✓ Agora me manda o <strong>link do produto</strong> (Mercado Livre, Amazon, Shopee ou TikTok Shop): é ele que vira o botão de compra e garante a sua comissão."
      : "Pra começar, cola aqui o <strong>link do produto</strong>: Mercado Livre, Amazon, Shopee ou TikTok Shop (de preferência o seu link de afiliado).");
  }

  if (chat.etapa === "preco") {
    const n = lerNumero(texto);
    if (n && n > 0) {
      chat.rascunho.preco = n;
      msg("bot", `Anotado: <strong>${dinheiro(n)}</strong> ✓`);
      return proximo();
    }
    return msg("bot", "Não entendi o preço. Escreve só o valor, por exemplo <strong>89,90</strong>.");
  }

  if (chat.etapa === "titulo") {
    if (imagens.length) adicionarFotosAoRascunho(imagens);
    if (!texto) return proximo();
    chat.rascunho.titulo = texto.replace(/\s+/g, " ").slice(0, 120);
    // Se ela já mandou o preço junto ("Air fryer 4L por 299,90"), aproveita.
    const preco = texto.match(/(?:r\$|por)\s*([\d.]+,\d{2}|\d+(?:,\d{2})?)/i);
    if (preco && !chat.rascunho.preco) {
      chat.rascunho.preco = lerNumero(preco[1]);
      chat.rascunho.titulo = texto.slice(0, preco.index).replace(/[\s,:-]*(\bpor\b)?[\s,:-]*$/i, "").slice(0, 120) || chat.rascunho.titulo;
    }
    msg("bot", "Anotado ✓");
    return proximo();
  }

  if (chat.etapa === "categoria" && texto && !imagens.length) {
    const achada = nomesCategorias().find((c) => semAcento(c) === semAcento(texto)) ??
      nomesCategorias().find((c) => semAcento(texto).includes(semAcento(c)));
    if (achada) {
      chat.rascunho.categoria = achada;
      msg("bot", `Categoria: <strong>${esc(achada)}</strong> ✓`);
      return proximo();
    }
    chat.catProposta = texto.trim().slice(0, 40);
    return msg("bot", `Não tenho a categoria “${esc(chat.catProposta)}”. Quer que eu crie?`, [
      { texto: `criar “${chat.catProposta}”`, acao: "cat-criar", principal: true },
      { texto: "escolher da lista", acao: "cat-lista" },
    ]);
  }

  if (chat.etapa === "nova-categoria" && texto) {
    chat.catProposta = texto.trim().slice(0, 40);
    return acao("cat-criar");
  }

  if (chat.etapa === "links") {
    if (imagens.length) adicionarFotosAoRascunho(imagens);
    if (!urls.length) {
      if (!texto) return;
      return msg("bot", "Cola aqui os links da Amazon, Shopee ou TikTok. Se não tiver mais nenhum, toque em <strong>pronto</strong>.", [{ texto: "pronto", acao: "pronto", principal: true }]);
    }
    const aceitos = [], recusados = [];
    for (const u of urls) {
      const loja = lojaDoLink(u);
      if (loja) {
        chat.rascunho[loja.chave] = u;
        aceitos.push(loja.nome);
      } else recusados.push(u);
    }
    const temAlgum = LOJAS.filter((l) => chat.rascunho[l.chave]).map((l) => `✓ ${l.nome}`).join("<br>");
    return msg("bot",
      (aceitos.length ? `Anotei: <strong>${aceitos.join(", ")}</strong>.<br>` : "") +
      (recusados.length ? `Esse link eu não reconheci como Mercado Livre, Amazon, Shopee ou TikTok Shop: <em>${esc(recusados[0])}</em><br>` : "") +
      (temAlgum ? `<br>Botões extras:<br>${temAlgum}` : "") +
      "<br><br>Tem mais algum? Se não, toque em <strong>pronto</strong>.",
      [{ texto: "pronto", acao: "pronto", principal: true }]);
  }

  // Revisão: fotos novas entram no anúncio; texto livre vira pedido de ajuste para a IA
  if (imagens.length && chat.rascunho) {
    adicionarFotosAoRascunho(imagens);
    msg("bot", `Adicionei ${imagens.length > 1 ? "as fotos" : "a foto"} ao anúncio ✓` + cartaoPrevia(chat.rascunho));
    if (!texto) return repetirPergunta();
  }
  if (!chat.rascunho) return;
  // Montando sem IA e ainda sem foto: o texto não vira "ajuste", só lembra da foto.
  if (texto && chat.feito.manual && chat.etapa === "revisao") return proximo();
  if (texto) return ajustar(texto);
}

function pedirPrint() {
  chat.etapa = "link";
  msg("bot", "Link anotado ✓ Esse anúncio não abriu pra mim, então me manda o <strong>print do anúncio</strong> 📎 (com nome e preço aparecendo).<br><br>Sem print? Manda uma <strong>foto do produto</strong> e escreve (ou fala no 🎤) o <strong>nome e o preço</strong>, por exemplo: “Vestido midi de linho, R$ 89,90”.");
}

function adicionarFotosAoRascunho(imagens) {
  chat.rascunho.fotos = [...(chat.rascunho.fotos ?? []), ...imagens];
}

async function criar(imagens, texto) {
  chat.etapa = "ocupado";
  const loja = chat.loja ?? lojaDoLink(chat.link) ?? LOJAS[0];
  const t = digitando(imagens.length ? "lendo o print" : texto ? "montando o anúncio" : `abrindo o anúncio ${nomeComArtigo(loja)} (leva uns segundos)`);
  try {
    const r = await assistenteCriar({ link: chat.link, loja: loja.id, imagens, texto });
    const produto = r.produto;
    const mensagem = r.campos?.mensagem ?? "";
    chat.prints = Array.isArray(r.prints) ? r.prints : [];
    pararDigitando(t);
    chat.pendentes = [];
    chat.textoPendente = "";
    chat.rascunho = { ...produto, ...LINKS_VAZIOS, [loja.chave]: linkAfiliado(chat.link, loja.id) ?? chat.link, tipo: "achadinho" };
    chat.feito = {};
    if (chat.rascunho.categoria && categoriaValida(chat.rascunho.categoria)) chat.rascunho.categoria = nomeOficial(chat.rascunho.categoria);
    msg("bot",
      `${esc(mensagem || "Montei o anúncio ✦")}` + cartaoPrevia(chat.rascunho));
    proximo();
  } catch (err) {
    pararDigitando(t);
    // A IA funcionou, mas faltou material (só o link): continua esperando o print ou o texto, com o mesmo link.
    if (err.status === 422) {
      chat.etapa = "link";
      if (imagens.length) chat.pendentes = imagens;
      if (texto) chat.textoPendente = texto;
      return pedirPrint();
    }
    // IA indisponível: monta junto com ela, pergunta por pergunta, sem travar.
    chat.pendentes = [];
    chat.textoPendente = "";
    chat.feito = { manual: true };
    chat.rascunho = {
      ...LINKS_VAZIOS, [loja.chave]: chat.link, tipo: "achadinho", fotos: [...imagens], titulo: null, preco: null, preco_original: null,
      descricao: texto && texto.length > 60 ? texto.slice(0, 1500) : null, categoria: null, tags: [], disponivel: true,
    };
    msg("bot",
      `A IA não respondeu agora (${esc(err.message)}). Sem problema: vamos montar juntas, é rapidinho ✦`,
      [{ texto: "prefiro o formulário", acao: "editar" }]);
    proximo();
  }
}

// Decide a próxima pergunta olhando o que ainda falta no anúncio.
function proximo() {
  const r = chat.rascunho;
  if (!r) return;
  if (!r.titulo) {
    chat.etapa = "titulo";
    return msg("bot", "Qual é o <strong>nome do produto</strong>? (ex.: Air fryer 4L digital Mondial)");
  }
  if (!r.preco) {
    chat.etapa = "preco";
    return msg("bot", "Qual é o <strong>preço agora</strong>? (ex.: 89,90)");
  }
  if (!r.fotos?.length) {
    chat.etapa = "revisao";
    if (chat.prints?.length) {
      return msg("bot",
        "Peguei as informações do print ✓ Mas ele é a página inteira do anúncio (com textos e botões) e não fica bonito como foto na vitrine.<br><br>" +
        "Você tem uma <strong>foto do produto</strong>, ou um <strong>print só do produto</strong> (recortado, sem textos)? Manda aqui 📎",
        [{ texto: "usar o print mesmo", acao: "usar-print" }]);
    }
    return msg("bot", "Me manda uma <strong>foto do produto</strong> aqui no chat 📎 (ou um print só do produto, recortado).");
  }
  if (!chat.feito.tipo) return perguntarTipo();
  if (!categoriaValida(r.categoria)) return perguntarCategoria();
  r.categoria = nomeOficial(r.categoria);
  if (campanhaAtiva() && !chat.feito.campanha) return perguntarCampanha();
  if (!chat.feito.outros) return perguntarOutros();
  return confirmar();
}

function perguntarCategoria() {
  chat.etapa = "categoria";
  const sugestao = chat.rascunho.categoria ? ` (a IA sugeriu “${esc(chat.rascunho.categoria)}”, que não está na lista)` : "";
  msg("bot", `Em qual <strong>categoria</strong> ele entra?${sugestao}`,
    [...nomesCategorias().map((c) => ({ texto: c, acao: "cat:" + c, ativo: c === chat.rascunho.categoria })),
     { texto: "+ criar nova categoria", acao: "cat-nova" }]);
}

function perguntarCampanha() {
  chat.etapa = "campanha";
  msg("bot", `Entra no especial <strong>${esc(CAMPANHA.nome)}</strong> da vitrine?`, [
    { texto: "sim, é bom pra presente/festas", acao: "campanha:sim", principal: naCampanha(chat.rascunho) },
    { texto: "não", acao: "campanha:nao" },
  ]);
}

async function ajustar(pedido) {
  const etapaAntes = chat.etapa;
  chat.etapa = "ocupado";
  const t = digitando("ajustando");
  try {
    const { campos } = await assistenteAjustar(chat.rascunho, pedido);
    pararDigitando(t);
    for (const k of ["titulo", "descricao", "preco", "preco_original", "avaliacao_media", "avaliacao_total"]) {
      if (campos[k] !== undefined) chat.rascunho[k] = campos[k];
    }
    // Categoria só muda se a IA devolver uma da lista; senão o chat pergunta com os botões.
    if (campos.categoria && categoriaValida(campos.categoria)) chat.rascunho.categoria = nomeOficial(campos.categoria);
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
  const faltam = LOJAS.filter((l) => !chat.rascunho[l.chave]).map((l) => l.nome);
  if (!faltam.length) { chat.feito.outros = true; return confirmar(); }
  msg("bot", `<strong>Gey, esse produto tem em mais canais de venda?</strong> (${faltam.join(", ")})`, [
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
      { texto: "trocar categoria", acao: "trocar-cat" },
      { texto: "editar detalhes", acao: "editar" },
      { texto: "descartar", acao: "descartar" },
    ]);
}

function repetirPergunta() {
  if (!chat.rascunho) return;
  if (chat.etapa === "links") return msg("bot", "Pode colar os outros links ou tocar em <strong>pronto</strong>.", [{ texto: "pronto", acao: "pronto", principal: true }]);
  if (chat.etapa === "confirmar") return confirmar();
  return proximo();
}

async function acao(a) {
  if (a.startsWith("g-")) return acaoGestao(a);
  if (!chat.rascunho && !["novo", "manual"].includes(a)) return;
  if (a === "usar-print") {
    chat.rascunho.fotos = [...(chat.prints ?? [])];
    chat.prints = [];
    msg("bot", "Combinado: vou usar o print como foto. Se depois conseguir uma foto do produto, é só mandar aqui ou trocar no formulário.");
    return proximo();
  }
  if (a.startsWith("tipo:")) {
    chat.rascunho.tipo = a.slice(5);
    chat.feito.tipo = true;
    return proximo();
  }
  if (a.startsWith("cat:")) {
    chat.rascunho.categoria = a.slice(4);
    return proximo();
  }
  if (a === "cat-nova") {
    chat.etapa = "nova-categoria";
    return msg("bot", "Qual o nome da nova categoria? (ex.: Pets)");
  }
  if (a === "cat-lista" || a === "trocar-cat") return perguntarCategoria();
  if (a === "cat-criar") {
    try {
      chat.rascunho.categoria = await criarCategoria(chat.catProposta);
      msg("bot", `Criei a categoria <strong>${esc(chat.rascunho.categoria)}</strong> ✓ Ela já aparece no menu da vitrine.`);
    } catch (err) {
      msg("bot", esc(err.message));
      return perguntarCategoria();
    }
    return proximo();
  }
  if (a.startsWith("campanha:")) {
    chat.rascunho.tags = comCampanha(chat.rascunho.tags, a === "campanha:sim");
    chat.feito.campanha = true;
    return proximo();
  }
  if (a === "outros:sim") {
    chat.etapa = "links";
    const faltam = LOJAS.filter((l) => !chat.rascunho[l.chave]).map((l) => `<strong>${l.nome}</strong>`);
    return msg("bot", `Cola aqui os links (${faltam.join(", ")}). Pode mandar todos de uma vez, eu reconheço a loja e coloco cada um no botão certo.`);
  }
  if (a === "outros:nao" || a === "pronto") {
    chat.feito.outros = true;
    return confirmar();
  }
  if (a === "continuar") return repetirPergunta();
  if (a === "trocar-link") {
    const link = chat.proximoLink, lojaNova = chat.proximaLoja;
    chatInicio();
    chat.link = link;
    chat.loja = lojaNova ?? lojaDoLink(link);
    return criar([], "");
  }
  if (a === "manual") {
    abrirRascunho({ ...LINKS_VAZIOS, [(chat.loja ?? lojaDoLink(chat.link) ?? LOJAS[0]).chave]: chat.link, tipo: "achadinho", fotos: chat.pendentes }, { origem: "manual" });
    return;
  }
  if (a === "editar") {
    abrirRascunho(chat.rascunho, { origem: chat.feito.manual ? "manual" : "ml" });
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
    if (!p.titulo || !p.preco || !categoriaValida(p.categoria)) return proximo();
    if (!LOJAS.some((l) => p[l.chave])) return msg("bot", "Falta o link de compra. Cola aqui o link do produto (Mercado Livre, Amazon, Shopee ou TikTok Shop).");
    chat.etapa = "ocupado";
    const t = digitando("publicando");
    try {
      await salvarProduto({ ...p, disponivel: p.disponivel ?? true, expira_em: expiracaoPara(p.tipo) });
      pararDigitando(t);
      msg("bot", `Publicado na vitrine ✦ <a href="../../" target="_blank">ver a vitrine ↗</a><br><br>Manda o próximo link quando quiser.`);
      chat.rascunho = null;
      chat.link = null;
      chat.loja = null;
      chat.etapa = "link";
      await carregarLista();
    } catch (err) {
      pararDigitando(t);
      chat.etapa = "confirmar";
      msg("bot", `Não consegui publicar: ${esc(err.message)}`, [{ texto: "tentar de novo", acao: "publicar", principal: true }]);
    }
  }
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


// =====================================================================
// Gestão dos anúncios publicados pelo chat
// =====================================================================
function situacaoCurta(p) {
  if (!p.disponivel) return "fora do ar no ML";
  if (!p.ativo) return "pausado";
  if (p.expira_em && new Date(p.expira_em) < new Date()) return "vencido";
  return "no ar";
}

function resumoParaIA() {
  return todos.slice(0, 300).map((p) => ({
    id: p.id, titulo: p.titulo, preco: p.preco, preco_original: p.preco_original, categoria: p.categoria,
    tipo: p.tipo, situacao: situacaoCurta(p), natal: naCampanha(p),
    lojas: LOJAS.filter((l) => p[l.chave]).map((l) => l.id),
  }));
}

function linhaProduto(p) {
  return `<div class="chat__item"><img src="${esc(p.fotos?.[0] ?? "")}" alt=""><div><strong>${esc(p.titulo)}</strong><br><small>${dinheiro(p.preco)} · ${esc(p.categoria ?? "sem categoria")} · ${TIPOS[p.tipo]?.nome ?? ""} · ${situacaoCurta(p)}</small></div></div>`;
}

const AJUDA_GESTAO = "Posso <strong>editar</strong> (preço, título, descrição, categoria, tipo, links, fotos), <strong>pausar</strong>, <strong>reativar</strong>, <strong>renovar</strong>, <strong>excluir</strong> ou <strong>listar</strong> anúncios. Ex.: “muda o preço do vestido para 79,90”.";

async function gerenciar(texto, imagens) {
  chat.etapa = "ocupado";
  const t = digitando("procurando o anúncio");
  let r, aviso = "";
  try {
    r = await assistenteGerenciar(texto, resumoParaIA(), imagens.length);
  } catch (err) {
    r = interpretarLocal(texto, todos);
    if (!err.local) aviso = `<p class="chat__falta">(a IA não respondeu: ${esc(err.message)}. Entendi do meu jeito, confira antes de confirmar.)</p>`;
  }
  pararDigitando(t);
  chat.etapa = "link";
  chat.gestaoTexto = null;
  r.alteracoes = { ...alteracoesVazias(), ...(r.alteracoes ?? {}) };
  const ids = new Set(todos.map((p) => p.id));
  r.produto_ids = (r.produto_ids ?? []).filter((id) => ids.has(id));
  const alvos = r.produto_ids.map((id) => todos.find((p) => p.id === id));

  if (r.acao === "novo_anuncio") {
    chat.textoPendente = [chat.textoPendente, texto].filter(Boolean).join("\n");
    if (imagens.length) chat.pendentes.push(...imagens);
    return msg("bot", "Entendi que é um anúncio novo ✓ Me manda o <strong>link do produto</strong> (Mercado Livre, Amazon, Shopee ou TikTok Shop).");
  }
  if (r.acao === "listar") {
    if (!alvos.length) return msg("bot", (r.mensagem ? esc(r.mensagem) + "<br>" : "") + "Não achei nenhum anúncio assim." + aviso);
    return msg("bot",
      `${esc(r.mensagem || `Achei ${alvos.length} ${alvos.length === 1 ? "anúncio" : "anúncios"}:`)}${aviso}` +
      alvos.slice(0, 15).map(linhaProduto).join("") +
      (alvos.length > 15 ? `<p class="chat__falta">e mais ${alvos.length - 15}. Use a busca da lista “Na vitrine”.</p>` : "") +
      `<p class="chat__dica">Quer mexer em algum? É só pedir.</p>`);
  }
  if (r.acao === "nenhuma" || !ACOES_COM_ALVO.includes(r.acao)) {
    return msg("bot", esc(r.mensagem || "Não entendi o que fazer.") + "<br><br>" + AJUDA_GESTAO + aviso);
  }
  if (!alvos.length) {
    chat.etapa = "gestao-qual";
    chat.gestaoTexto = texto;
    chat.gestaoImagens = imagens;
    return msg("bot", esc(r.pergunta || "De qual anúncio você está falando? Escreve uma parte do nome.") + aviso);
  }
  // Várias opções para um pedido de um produto só: pergunta qual
  const variosPermitidos = r.varios || /\b(todos|todas)\b/i.test(texto);
  if (alvos.length > 1 && !variosPermitidos) {
    chat.gestao = { ...r, imagens };
    return msg("bot", "Achei mais de um. Qual deles?" + aviso + alvos.slice(0, 8).map(linhaProduto).join(""),
      [...alvos.slice(0, 8).map((p) => ({ texto: p.titulo.slice(0, 40), acao: "g-um:" + p.id })),
       ...(alvos.length > 1 ? [{ texto: `todos (${alvos.length})`, acao: "g-todos" }] : []),
       { texto: "cancelar", acao: "g-cancelar" }]);
  }
  chat.gestao = { ...r, imagens };
  return confirmarGestao(aviso);
}

const ACOES_COM_ALVO = ["editar", "pausar", "reativar", "excluir", "renovar", "abrir_formulario"];
const VERBO = { pausar: "Pausar (sai da vitrine, dá pra voltar depois)", reativar: "Voltar para a vitrine", excluir: "Excluir de vez", renovar: "Renovar o prazo" };

function confirmarGestao(aviso = "") {
  const g = chat.gestao;
  const alvos = g.produto_ids.map((id) => todos.find((p) => p.id === id)).filter(Boolean);
  if (g.acao === "abrir_formulario") {
    if (alvos.length === 1) {
      msg("bot", `Abrindo “${esc(alvos[0].titulo)}” no formulário 👇`);
      return abrirRascunho(alvos[0], { editando: true });
    }
  }
  let corpo = "";
  if (g.acao === "editar") {
    const blocos = alvos.map((p) => {
      const linhas = descreverMudancas(p, g.alteracoes, { fotos: g.imagens.length });
      return linhas.length ? `${linhaProduto(p)}<ul class="chat__mudancas">${linhas.map((l) => `<li>${l}</li>`).join("")}</ul>` : "";
    }).filter(Boolean);
    if (!blocos.length) {
      chat.gestao = null;
      return msg("bot", "Não vi nada para mudar nesse pedido. Me diz o que quer trocar (preço, título, categoria…)." + aviso,
        alvos.length === 1 ? [{ texto: "abrir no formulário", acao: "g-form:" + alvos[0].id }] : []);
    }
    corpo = `${esc(g.mensagem || "Vou fazer estas mudanças:")}${blocos.join("")}`;
  } else {
    corpo = `<strong>${VERBO[g.acao]}</strong>:${alvos.map(linhaProduto).join("")}`;
  }
  chat.etapa = "gestao-confirmar";
  msg("bot", corpo + aviso, [
    { texto: g.acao === "excluir" ? "sim, excluir" : "confirmar", acao: "g-confirmar", principal: g.acao !== "excluir", perigo: g.acao === "excluir" },
    ...(alvos.length === 1 && g.acao !== "excluir" ? [{ texto: "abrir no formulário", acao: "g-form:" + alvos[0].id }] : []),
    { texto: "cancelar", acao: "g-cancelar" },
  ]);
}

async function aplicarEdicao(p, alt, imagens) {
  const c = {};
  if (alt.titulo) c.titulo = alt.titulo.trim().slice(0, 140);
  if (alt.descricao) c.descricao = alt.descricao.trim();
  if (alt.preco != null) { c.preco = alt.preco; c.preco_atualizado_em = new Date().toISOString(); }
  const preco = c.preco ?? p.preco;
  if (alt.preco_original != null) c.preco_original = alt.preco_original > preco ? alt.preco_original : null;
  else if (c.preco != null && p.preco_original != null && p.preco_original <= c.preco) c.preco_original = null;
  if (alt.criar_categoria) c.categoria = await criarCategoria(alt.criar_categoria);
  else if (alt.categoria) {
    if (!categoriaValida(alt.categoria)) throw new Error(`A categoria “${alt.categoria}” não existe. Peça para criar ou escolha uma da lista.`);
    c.categoria = nomeOficial(alt.categoria);
  }
  if (alt.tipo && TIPOS[alt.tipo]) { c.tipo = alt.tipo; c.expira_em = expiracaoPara(alt.tipo); }
  let tags = [...(p.tags ?? [])];
  if (alt.natal != null) tags = comCampanha(tags, alt.natal);
  if (alt.tags_adicionar?.length) tags = [...new Set([...tags, ...alt.tags_adicionar.map((x) => x.toLowerCase().trim()).filter(Boolean)])];
  if (alt.tags_remover?.length) tags = tags.filter((x) => !alt.tags_remover.some((r) => semAcento(r) === semAcento(x)));
  if (JSON.stringify(tags) !== JSON.stringify(p.tags ?? [])) c.tags = tags;
  for (const l of LOJAS) {
    const v = alt[l.chave];
    if (v) {
      if (!linkValido(v, l)) throw new Error(`O link informado para ${l.nome} não é da ${l.nome}.`);
      c[l.chave] = v;
    }
    if ((alt.remover_links ?? []).includes(l.id)) c[l.chave] = null;
  }
  if (!LOJAS.some((l) => (l.chave in c ? c[l.chave] : p[l.chave]))) throw new Error("O anúncio precisa ficar com pelo menos um botão de compra.");
  if (imagens.length && alt.fotos) {
    const atuais = p.fotos ?? [];
    c.fotos = alt.fotos === "substituir" ? [...imagens] : alt.fotos === "capa" ? [...imagens, ...atuais] : [...atuais, ...imagens];
  }
  if (!Object.keys(c).length) return false;
  await atualizarCampos(p.id, c);
  return true;
}

async function acaoGestao(a) {
  const g = chat.gestao;
  if (a === "g-cancelar") {
    chat.gestao = null;
    chat.etapa = "link";
    return msg("bot", "Cancelado, não mexi em nada ✓");
  }
  if (a.startsWith("g-form:")) {
    const p = todos.find((x) => x.id === a.slice(7));
    chat.gestao = null;
    chat.etapa = "link";
    if (p) abrirRascunho(p, { editando: true });
    return;
  }
  if (!g) return;
  if (a.startsWith("g-um:")) {
    g.produto_ids = [a.slice(5)];
    return confirmarGestao();
  }
  if (a === "g-todos") {
    g.varios = true;
    return confirmarGestao();
  }
  if (a !== "g-confirmar") return;
  chat.etapa = "ocupado";
  const t = digitando("salvando");
  const alvos = g.produto_ids.map((id) => todos.find((p) => p.id === id)).filter(Boolean);
  const feitos = [], erros = [];
  for (const p of alvos) {
    try {
      if (g.acao === "editar") { if (await aplicarEdicao(p, g.alteracoes, g.imagens ?? [])) feitos.push(p.titulo); }
      else if (g.acao === "pausar") { await atualizarCampos(p.id, { ativo: false }); feitos.push(p.titulo); }
      else if (g.acao === "reativar") {
        const vencido = p.expira_em && new Date(p.expira_em) < new Date();
        await atualizarCampos(p.id, { ativo: true, ...(vencido ? { expira_em: expiracaoPara(p.tipo) } : {}) });
        feitos.push(p.titulo);
      } else if (g.acao === "renovar") { await atualizarCampos(p.id, { ativo: true, expira_em: expiracaoPara(p.tipo) }); feitos.push(p.titulo); }
      else if (g.acao === "excluir") { await excluirProduto(p.id); feitos.push(p.titulo); }
    } catch (err) {
      erros.push(`${p.titulo}: ${err.message}`);
    }
  }
  pararDigitando(t);
  chat.gestao = null;
  chat.etapa = "link";
  await carregarLista();
  const verbo = { editar: "Atualizado", pausar: "Pausado", reativar: "De volta na vitrine", renovar: "Renovado", excluir: "Excluído" }[g.acao];
  msg("bot",
    (feitos.length ? `${verbo} ✓ ${feitos.map((x) => `<br>• ${esc(x)}`).join("")}` : "Nada foi alterado.") +
    (erros.length ? `<p class="chat__falta">Não consegui: ${erros.map(esc).join("; ")}</p>` : "") +
    `<p class="chat__dica">Mais alguma coisa? Pode pedir outra mudança ou mandar o próximo link.</p>`);
}
