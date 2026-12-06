import { listarVitrine, modoDemo } from "./dados.js";
import { LOJAS, TIPOS, lojasDoProduto, dinheiro, desconto, quando, semAcento, esc, estrelas, milhar } from "./comum.js";

const $ = (s) => document.querySelector(s);

let produtos = [];
const estado = { q: "", cat: "", tipo: "", tag: "", lojas: new Set(), ordem: "recentes" };

// ---------- estado <-> URL (para a Gey compartilhar buscas e categorias) ----------
function lerURL() {
  const p = new URLSearchParams(location.search);
  estado.q = p.get("q") ?? "";
  estado.cat = p.get("cat") ?? "";
  estado.tipo = p.get("tipo") ?? "";
  estado.tag = p.get("tag") ?? "";
  estado.ordem = p.get("ordem") ?? "recentes";
  estado.lojas = new Set((p.get("loja") ?? "").split(",").filter(Boolean));
}

function gravarURL() {
  const p = new URLSearchParams();
  if (estado.q) p.set("q", estado.q);
  if (estado.cat) p.set("cat", estado.cat);
  if (estado.tipo) p.set("tipo", estado.tipo);
  if (estado.tag) p.set("tag", estado.tag);
  if (estado.lojas.size) p.set("loja", [...estado.lojas].join(","));
  if (estado.ordem !== "recentes") p.set("ordem", estado.ordem);
  const qs = p.toString();
  history.replaceState(null, "", qs ? `?${qs}` : location.pathname);
}

// ---------- filtro ----------
function textoBusca(p) {
  return semAcento([p.titulo, p.descricao, p.categoria, ...(p.tags ?? [])].join(" "));
}

function filtrar({ ignorar } = {}) {
  const termos = semAcento(estado.q).split(/\s+/).filter(Boolean);
  return produtos.filter((p) => {
    if (termos.length) {
      const t = p._busca;
      if (!termos.every((x) => t.includes(x))) return false;
    }
    if (ignorar !== "cat" && estado.cat && p.categoria !== estado.cat) return false;
    if (ignorar !== "tipo" && estado.tipo && p.tipo !== estado.tipo) return false;
    if (ignorar !== "tag" && estado.tag && !(p.tags ?? []).includes(estado.tag)) return false;
    if (ignorar !== "loja" && estado.lojas.size && !lojasDoProduto(p).some((l) => estado.lojas.has(l.id))) return false;
    return true;
  });
}

function ordenar(lista) {
  const l = [...lista];
  if (estado.ordem === "desconto") l.sort((a, b) => desconto(b) - desconto(a));
  if (estado.ordem === "menor") l.sort((a, b) => (a.preco ?? Infinity) - (b.preco ?? Infinity));
  if (estado.ordem === "avaliados") l.sort((a, b) => (b.avaliacao_media ?? 0) - (a.avaliacao_media ?? 0) || (b.avaliacao_total ?? 0) - (a.avaliacao_total ?? 0));
  return l;
}

function contar(lista, chave) {
  const m = new Map();
  for (const p of lista) for (const v of [].concat(chave(p) ?? [])) if (v) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

// ---------- render ----------
function cartao(p) {
  const off = desconto(p);
  const lojas = lojasDoProduto(p);
  return `
  <article class="card">
    <button class="card__abrir" data-id="${esc(p.id)}" aria-label="Ver detalhes de ${esc(p.titulo)}">
      <div class="card__foto">
        <img src="${esc(p.fotos?.[0] ?? "")}" alt="" loading="lazy">
        <span class="selo selo--${p.tipo}">${TIPOS[p.tipo]?.nome ?? ""}</span>
        ${off ? `<span class="off">-${off}%</span>` : ""}
      </div>
      <h3 class="card__titulo">${esc(p.titulo)}</h3>
      ${p.avaliacao_media ? `<p class="nota"><span class="estrelas" aria-hidden="true">${estrelas(p.avaliacao_media)}</span> ${String(p.avaliacao_media).replace(".", ",")} <span class="nota__total">(${milhar(p.avaliacao_total ?? 0)})</span></p>` : ""}
      <p class="preco">
        ${off ? `<s>${dinheiro(p.preco_original)}</s>` : ""}
        <strong>${dinheiro(p.preco)}</strong>
      </p>
      <p class="visto">preço visto no Mercado Livre em ${quando(p.preco_atualizado_em)}</p>
    </button>
    <div class="card__botoes">
      ${lojas.map((l) => botaoLoja(p, l)).join("")}
    </div>
  </article>`;
}

function botaoLoja(p, l) {
  return `<a class="comprar comprar--${l.id}" href="${esc(p[l.chave])}" target="_blank" rel="nofollow sponsored noopener">${l.botao}</a>`;
}

function renderMenu() {
  const cats = contar(produtos, (p) => p.categoria);
  $("#menu-cats").innerHTML =
    `<button data-cat="" class="${estado.cat ? "" : "ativo"}">todas</button>` +
    cats.map(([c]) => `<button data-cat="${esc(c)}" class="${estado.cat === c ? "ativo" : ""}">${esc(c)}</button>`).join("");

  document.querySelectorAll("#faixa-tipos button").forEach((b) => b.classList.toggle("ativo", b.dataset.tipo === estado.tipo));
}

function renderFiltros() {
  const semLoja = filtrar({ ignorar: "loja" });
  $("#filtro-lojas").innerHTML = LOJAS.map((l) => {
    const n = semLoja.filter((p) => p[l.chave]).length;
    return `<label class="check"><input type="checkbox" value="${l.id}" ${estado.lojas.has(l.id) ? "checked" : ""}> <span class="ponto ponto--${l.id}"></span>${l.nome} <span class="n">${n}</span></label>`;
  }).join("");

  const cats = contar(filtrar({ ignorar: "cat" }), (p) => p.categoria);
  $("#filtro-cats").innerHTML = cats
    .map(([c, n]) => `<li><button data-cat="${esc(c)}" class="${estado.cat === c ? "ativo" : ""}">${esc(c)} <span class="n">${n}</span></button></li>`)
    .join("");

  const tags = contar(filtrar({ ignorar: "tag" }), (p) => p.tags).slice(0, 20);
  $("#filtro-tags").innerHTML = tags
    .map(([t]) => `<button data-tag="${esc(t)}" class="tag ${estado.tag === t ? "ativo" : ""}">#${esc(t)}</button>`)
    .join("");
}

function renderAtivos() {
  const chips = [];
  if (estado.q) chips.push(["q", `“${estado.q}”`]);
  if (estado.tipo) chips.push(["tipo", TIPOS[estado.tipo].nome]);
  if (estado.cat) chips.push(["cat", estado.cat]);
  if (estado.tag) chips.push(["tag", `#${estado.tag}`]);
  for (const id of estado.lojas) chips.push([`loja:${id}`, LOJAS.find((l) => l.id === id)?.nome]);
  $("#filtros-ativos").innerHTML = chips
    .map(([k, txt]) => `<button class="chip" data-remover="${esc(k)}">${esc(txt)} ×</button>`)
    .join("");
}

function render() {
  const lista = ordenar(filtrar());
  $("#grade").innerHTML = lista.map(cartao).join("");
  $("#vazio").hidden = lista.length > 0;
  $("#contagem").textContent = `${lista.length} ${lista.length === 1 ? "oferta" : "ofertas"}`;
  $("#ver-ofertas").textContent = `ver ${lista.length} ${lista.length === 1 ? "oferta" : "ofertas"}`;
  $("#busca").value = estado.q;
  $("#ordem").value = estado.ordem;
  renderMenu();
  renderFiltros();
  renderAtivos();
  gravarURL();
}

// ---------- detalhe ----------
function abrirDetalhe(id) {
  const p = produtos.find((x) => x.id === id);
  if (!p) return;
  const off = desconto(p);
  const d = $("#detalhe");
  d.innerHTML = `
    <button class="detalhe__fechar" aria-label="Fechar">×</button>
    <div class="detalhe__grid">
      <div class="galeria">
        <img class="galeria__principal" src="${esc(p.fotos?.[0] ?? "")}" alt="${esc(p.titulo)}">
        ${p.fotos?.length > 1 ? `<div class="galeria__miniaturas">${p.fotos.map((f, i) => `<button data-foto="${esc(f)}" class="${i === 0 ? "ativo" : ""}"><img src="${esc(f)}" alt=""></button>`).join("")}</div>` : ""}
      </div>
      <div class="detalhe__info">
        <span class="selo selo--${p.tipo} selo--estatico">${TIPOS[p.tipo]?.nome}</span>
        <h2>${esc(p.titulo)}</h2>
        ${p.avaliacao_media ? `<p class="nota"><span class="estrelas">${estrelas(p.avaliacao_media)}</span> ${String(p.avaliacao_media).replace(".", ",")} <span class="nota__total">(${milhar(p.avaliacao_total ?? 0)} avaliações no Mercado Livre)</span></p>` : ""}
        <p class="preco preco--grande">${off ? `<s>${dinheiro(p.preco_original)}</s>` : ""}<strong>${dinheiro(p.preco)}</strong>${off ? `<span class="off off--inline">-${off}%</span>` : ""}</p>
        <p class="visto">preço visto no Mercado Livre em ${quando(p.preco_atualizado_em)}. Nas outras lojas o preço pode ser diferente.</p>
        <p class="detalhe__onde">Escolha onde comprar:</p>
        <div class="detalhe__botoes">${lojasDoProduto(p).map((l) => botaoLoja(p, l)).join("")}</div>
        ${p.descricao ? `<details class="descricao"><summary>descrição do produto</summary><p>${esc(p.descricao).replace(/\n/g, "<br>")}</p></details>` : ""}
        ${p.tags?.length ? `<div class="tags tags--detalhe">${p.tags.map((t) => `<button class="tag" data-tag="${esc(t)}">#${esc(t)}</button>`).join("")}</div>` : ""}
      </div>
    </div>`;
  d.showModal();
}

// ---------- eventos ----------
function ligar() {
  $("#form-busca").addEventListener("submit", (e) => {
    e.preventDefault();
    estado.q = $("#busca").value.trim();
    render();
  });
  let t;
  $("#busca").addEventListener("input", () => {
    clearTimeout(t);
    t = setTimeout(() => {
      estado.q = $("#busca").value.trim();
      render();
    }, 200);
  });

  $("#ordem").addEventListener("change", (e) => {
    estado.ordem = e.target.value;
    render();
  });

  document.addEventListener("click", (e) => {
    const alvo = e.target.closest("button, a");
    if (!alvo) return;

    if (alvo.dataset.cat !== undefined) {
      estado.cat = estado.cat === alvo.dataset.cat ? "" : alvo.dataset.cat;
      render();
    } else if (alvo.dataset.tipo !== undefined) {
      estado.tipo = alvo.dataset.tipo;
      render();
    } else if (alvo.dataset.tag !== undefined) {
      estado.tag = estado.tag === alvo.dataset.tag ? "" : alvo.dataset.tag;
      $("#detalhe").close();
      render();
    } else if (alvo.dataset.remover) {
      const k = alvo.dataset.remover;
      if (k.startsWith("loja:")) estado.lojas.delete(k.slice(5));
      else estado[k] = "";
      render();
    } else if (alvo.classList.contains("card__abrir")) {
      abrirDetalhe(alvo.dataset.id);
    } else if (alvo.classList.contains("detalhe__fechar")) {
      $("#detalhe").close();
    } else if (alvo.dataset.foto) {
      $(".galeria__principal").src = alvo.dataset.foto;
      document.querySelectorAll(".galeria__miniaturas button").forEach((b) => b.classList.toggle("ativo", b === alvo));
    } else if (alvo.id === "limpar" || alvo.id === "limpar2") {
      Object.assign(estado, { q: "", cat: "", tipo: "", tag: "", lojas: new Set() });
      document.body.classList.remove("filtros-abertos");
      render();
    } else if (alvo.id === "abrir-filtros") {
      document.body.classList.add("filtros-abertos");
    } else if (alvo.id === "fechar-filtros" || alvo.id === "ver-ofertas") {
      document.body.classList.remove("filtros-abertos");
    }
  });

  $("#filtro-lojas").addEventListener("change", (e) => {
    const id = e.target.value;
    e.target.checked ? estado.lojas.add(id) : estado.lojas.delete(id);
    render();
  });

  $("#detalhe").addEventListener("click", (e) => {
    if (e.target === e.currentTarget) e.currentTarget.close();
  });
}

async function iniciar() {
  $("#aviso-demo").hidden = !modoDemo;
  lerURL();
  ligar();
  $("#grade").innerHTML = `<p class="carregando">carregando ofertas…</p>`;
  try {
    produtos = (await listarVitrine()).map((p) => ({ ...p, _busca: textoBusca(p) }));
  } catch (e) {
    console.error(e);
    $("#grade").innerHTML = `<p class="carregando">Não consegui carregar as ofertas. Tente de novo em instantes.</p>`;
    return;
  }
  render();
}

iniciar();
