import { listarVitrine, listarCategorias, modoDemo } from "./dados.js?v=f15f0fc483";
import { registrar } from "./metricas.js?v=f15f0fc483";
import { agendarComunidade } from "./comunidade.js?v=f15f0fc483";
import {
  LOJAS, TIPOS, CAMPANHA, lojasDoProduto, dinheiro, desconto, quando, semAcento, esc, estrelas, milhar,
  campanhaAtiva, naCampanha, GRUPOS, GRUPO_MAIS, grupoDaCategoria, grupoPorId, imagemPadraoCategoria, CATEGORIAS_PADRAO,
} from "./comum.js?v=f15f0fc483";

const $ = (s) => document.querySelector(s);

let produtos = [];
let categorias = [];
const estado = { q: "", cat: "", grupo: "", tipo: "", tag: "", lojas: new Set(), ordem: "recentes", ver: "" };

// ---------- estado <-> URL (dá pra compartilhar qualquer busca, categoria ou especial) ----------
function lerURL() {
  const p = new URLSearchParams(location.search);
  estado.q = p.get("q") ?? "";
  estado.cat = p.get("cat") ?? "";
  estado.grupo = grupoPorId(p.get("grupo") ?? "") ? p.get("grupo") : "";
  estado.tipo = p.get("tipo") ?? "";
  estado.tag = p.get("tag") ?? "";
  estado.ver = p.get("ver") ?? "";
  estado.ordem = p.get("ordem") ?? "recentes";
  estado.lojas = new Set((p.get("loja") ?? "").split(",").filter(Boolean));
}

function montarURL() {
  const p = new URLSearchParams();
  if (estado.q) p.set("q", estado.q);
  if (estado.grupo) p.set("grupo", estado.grupo);
  if (estado.cat) p.set("cat", estado.cat);
  if (estado.tipo) p.set("tipo", estado.tipo);
  if (estado.tag) p.set("tag", estado.tag);
  if (estado.lojas.size) p.set("loja", [...estado.lojas].join(","));
  if (estado.ordem !== "recentes") p.set("ordem", estado.ordem);
  if (estado.ver && !p.toString()) p.set("ver", estado.ver);
  const qs = p.toString();
  return qs ? `?${qs}` : location.pathname;
}

function emListagem() {
  return !!(estado.q || estado.cat || estado.grupo || estado.tipo || estado.tag || estado.lojas.size || estado.ver);
}

// ---------- filtro ----------
function textoBusca(p) {
  return semAcento([p.titulo, p.descricao, p.categoria, ...(p.tags ?? [])].join(" "));
}

function filtrar({ ignorar } = {}) {
  const termos = semAcento(estado.q).split(/\s+/).filter(Boolean);
  return produtos.filter((p) => {
    if (termos.length && !termos.every((x) => p._busca.includes(x))) return false;
    if (ignorar !== "cat" && estado.cat && semAcento(p.categoria) !== semAcento(estado.cat)) return false;
    if (ignorar !== "grupo" && estado.grupo && grupoDaCategoria(p.categoria).id !== estado.grupo) return false;
    if (ignorar !== "tipo" && estado.tipo && p.tipo !== estado.tipo) return false;
    if (ignorar !== "tag" && estado.tag && !(p.tags ?? []).some((t) => semAcento(t) === semAcento(estado.tag))) return false;
    if (ignorar !== "loja" && estado.lojas.size && !lojasDoProduto(p).some((l) => estado.lojas.has(l.id))) return false;
    return true;
  });
}

function ordenar(lista, ordem = estado.ordem) {
  const l = [...lista];
  if (ordem === "desconto") l.sort((a, b) => desconto(b) - desconto(a));
  if (ordem === "menor") l.sort((a, b) => (a.preco ?? Infinity) - (b.preco ?? Infinity));
  if (ordem === "avaliados") l.sort((a, b) => (b.avaliacao_media ?? 0) - (a.avaliacao_media ?? 0) || (b.avaliacao_total ?? 0) - (a.avaliacao_total ?? 0));
  return l;
}

function contar(lista, chave) {
  const m = new Map();
  for (const p of lista) for (const v of [].concat(chave(p) ?? [])) if (v) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

const linkCat = (nome) => `?cat=${encodeURIComponent(nome)}`;

// ---------- cartão de produto ----------
function cartao(p) {
  const off = desconto(p);
  return `
  <article class="card">
    <button class="card__abrir" data-id="${esc(p.id)}" aria-label="Ver detalhes de ${esc(p.titulo)}">
      <div class="card__foto">
        <img src="${esc(p.fotos?.[0] ?? "")}" alt="" loading="lazy">
        <div class="card__selos">
          ${off ? `<span class="off">-${off}%</span>` : ""}
          ${naCampanha(p) && campanhaAtiva() ? `<span class="selo selo--natal">✦ ${esc(CAMPANHA.curto)}</span>` : ""}
        </div>
        <span class="selo selo--${p.tipo} card__tipo">${TIPOS[p.tipo]?.nome ?? ""}</span>
      </div>
      <div class="card__corpo">
        <p class="card__cat">${esc(p.categoria ?? "")}</p>
        <h3 class="card__titulo">${esc(p.titulo)}</h3>
        <p class="nota">${p.avaliacao_media ? `<span class="estrelas" aria-hidden="true">${estrelas(p.avaliacao_media)}</span> ${String(p.avaliacao_media).replace(".", ",")} <span class="nota__total">(${milhar(p.avaliacao_total ?? 0)})</span>` : ""}</p>
        <p class="preco">
          ${off ? `<s>${dinheiro(p.preco_original)}</s>` : `<s aria-hidden="true"></s>`}
          <strong>${dinheiro(p.preco)}</strong>
        </p>
      </div>
    </button>
    <div class="card__botoes">
      ${lojasDoProduto(p).map((l) => botaoLoja(p, l)).join("")}
    </div>
  </article>`;
}

function botaoLoja(p, l) {
  return `<a class="comprar comprar--${l.id}" data-produto="${esc(p.id)}" data-loja="${l.id}" href="${esc(p[l.chave])}" target="_blank" rel="nofollow sponsored noopener">${l.botao}</a>`;
}

function trilho(lista, id) {
  return `
    <div class="trilho" data-trilho="${id}">
      <button class="trilho__seta trilho__seta--ant" data-rolar="-1" aria-label="anteriores">‹</button>
      <div class="trilho__itens">${lista.map(cartao).join("")}</div>
      <button class="trilho__seta trilho__seta--prox" data-rolar="1" aria-label="próximos">›</button>
    </div>`;
}

// ---------- menu e rodapé ----------
// Departamentos com as categorias que têm oferta no ar (o visitante nunca cai numa página vazia)
function menuGrupos() {
  const contagem = contar(produtos, (p) => p.categoria);
  const n = new Map(contagem.map(([c, k]) => [semAcento(c), k]));
  const nomes = categorias.map((c) => c.nome);
  for (const [c] of contagem) if (!nomes.some((x) => semAcento(x) === semAcento(c))) nomes.push(c);
  const grupos = [...GRUPOS, GRUPO_MAIS].map((g) => ({ ...g, itens: [] }));
  for (const nome of nomes) {
    const k = n.get(semAcento(nome)) ?? 0;
    if (!k) continue;
    grupos.find((g) => g.id === grupoDaCategoria(nome).id).itens.push({
      nome, n: k, imagem: categorias.find((c) => semAcento(c.nome) === semAcento(nome))?.imagem,
    });
  }
  return grupos.filter((g) => g.itens.length).map((g) => ({ ...g, total: g.itens.reduce((a, i) => a + i.n, 0) }));
}

// Miniaturas de uma lista de categorias, sem repetir imagem lado a lado. Prioridade:
// imagem salva → imagem de fábrica do nome exato → de fábrica por palavra-chave → foto do melhor produto → monograma.
function miniaturas(lista) {
  const usadas = new Set(lista.map((c) => c.imagem).filter(Boolean));
  const img = (src, cls = "") => `<img${cls ? ` class="${cls}"` : ""} src="${esc(src)}" alt="" loading="lazy">`;
  const fotoProduto = (nome) => produtos.filter((x) => semAcento(x.categoria) === semAcento(nome) && x.fotos?.[0])
    .sort((a, b) => (desconto(b) || 0) - (desconto(a) || 0))[0]?.fotos[0];
  const exata = (nome) => CATEGORIAS_PADRAO.find((c) => semAcento(c.nome) === semAcento(nome))?.imagem;
  const res = new Map();
  for (const c of lista) if (c.imagem) res.set(c.nome, img(c.imagem));
  for (const c of lista) {
    const e = !res.has(c.nome) && exata(c.nome);
    if (e && !usadas.has(e)) { usadas.add(e); res.set(c.nome, img(e)); }
  }
  for (const c of lista) {
    if (res.has(c.nome)) continue;
    const padrao = imagemPadraoCategoria(c.nome), foto = fotoProduto(c.nome);
    if (padrao && (!usadas.has(padrao) || !foto)) { usadas.add(padrao); res.set(c.nome, img(padrao)); }
    else if (foto) res.set(c.nome, img(foto, "mini-produto"));
    else {
      const letras = c.nome.trim().split(/\s+/).filter((w) => w.length > 2 || /^[A-ZÀ-Ú]/.test(w)).slice(0, 2).map((w) => w[0]).join("") || "✦";
      res.set(c.nome, `<span class="mini-monograma" aria-hidden="true">${esc(letras.toUpperCase())}</span>`);
    }
  }
  return res;
}

const SETA = `<svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="m2.5 4.5 3.5 3.5 3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const qtd = (n) => `${n} ${n === 1 ? "oferta" : "ofertas"}`;
let menuAberto = "";
let menuAbertoEm = 0;
let esperaMenu;

function renderMenu() {
  const grupos = menuGrupos();
  const itens = [];
  if (campanhaAtiva()) itens.push(`<a href="?tag=${CAMPANHA.tag}" data-nav class="menu-cats__natal ${estado.tag === CAMPANHA.tag ? "ativo" : ""}">✦ ${esc(CAMPANHA.nome)}</a>`);
  const botao = (id, nome, ativo) => `<button type="button" class="menu-cats__grupo ${ativo ? "ativo" : ""}" data-menu="${id}" aria-expanded="false" aria-controls="menu-painel">${esc(nome)} ${SETA}</button>`;
  itens.push(botao("ofertas", "Ofertas", !!(estado.tipo || estado.lojas.size)));
  const grupoAtual = estado.grupo || (estado.cat ? grupoDaCategoria(estado.cat).id : "");
  for (const g of grupos) itens.push(botao(g.id, g.nome, grupoAtual === g.id));
  $("#menu-cats").innerHTML = `<div class="menu-cats__trilho">${itens.join("")}</div><div class="menu-painel" id="menu-painel" hidden></div>`;
  menuAberto = "";

  // rodapé: categorias na ordem dos departamentos
  $("#rodape-cats").innerHTML = grupos.flatMap((g) => g.itens).map((c) => `<li><a href="${linkCat(c.nome)}" data-nav>${esc(c.nome)}</a></li>`).join("");
}

function painelOfertas() {
  const nTipo = (k) => produtos.filter((p) => p.tipo === k).length;
  const tipos = Object.entries(TIPOS).filter(([k]) => nTipo(k))
    .map(([k, v]) => `<li><a href="?tipo=${k}" data-nav>${esc(k === "achadinho" ? "Achadinhos" : v.nome)} <span class="n">${nTipo(k)}</span></a></li>`).join("");
  const lojas = LOJAS.map((l) => [l, produtos.filter((p) => p[l.chave]).length]).filter(([, k]) => k)
    .map(([l, k]) => `<li><a href="?loja=${l.id}" data-nav><span class="ponto ponto--${l.id}"></span>${esc(l.nome)} <span class="n">${k}</span></a></li>`).join("");
  return `<div class="menu-painel__in menu-painel__in--ofertas">
    <div><p class="menu-painel__titulo">Tipo de oferta</p><ul>${tipos}<li><a href="?ver=tudo" data-nav><strong>Todas as ofertas</strong> <span class="n">${produtos.length}</span></a></li></ul></div>
    <div><p class="menu-painel__titulo">Comprar por loja</p><ul>${lojas || `<li class="n">em breve</li>`}</ul></div>
    <div><p class="menu-painel__titulo">Para garimpar</p><ul>
      <li><a href="?ver=tudo&ordem=desconto" data-nav>Maiores descontos</a></li>
      <li><a href="?ver=tudo&ordem=avaliados" data-nav>Mais bem avaliados</a></li>
      <li><a href="?ver=tudo&ordem=menor" data-nav>Menor preço</a></li>
      <li><a href="?ver=tudo" data-nav>Novidades</a></li>
    </ul></div>
  </div>`;
}

function painelGrupo(g) {
  const mini = miniaturas(g.itens);
  return `<div class="menu-painel__in">
    <a class="menu-painel__tudo" href="?grupo=${g.id}" data-nav>Ver tudo em ${esc(g.nome)} <span>${qtd(g.total)}</span> <b aria-hidden="true">→</b></a>
    <ul class="menu-painel__cats">${g.itens.map((c) => `
      <li><a class="menu-painel__cat" href="${linkCat(c.nome)}" data-nav>
        <span class="menu-painel__img">${mini.get(c.nome)}</span>
        <span>${esc(c.nome)}<small>${qtd(c.n)}</small></span>
      </a></li>`).join("")}
    </ul>
  </div>`;
}

function abrirMenu(id) {
  const painel = $("#menu-painel");
  if (!painel) return;
  id = id || "";
  menuAberto = id;
  document.querySelectorAll("[data-menu]").forEach((b) => b.setAttribute("aria-expanded", String(b.dataset.menu === id)));
  if (!id) { painel.hidden = true; painel.innerHTML = ""; return; }
  const g = menuGrupos().find((x) => x.id === id);
  painel.innerHTML = id === "ofertas" ? painelOfertas() : g ? painelGrupo(g) : "";
  painel.hidden = false;
}
const fecharMenu = () => menuAberto && abrirMenu("");

// ---------- home ----------
const SLIDES_FIXOS = [
  { img: "img/hero-moda.webp", kicker: "Curadoria Genally", titulo: "Descubra o extraordinário nas melhores escolhas.", texto: "Promoções e achadinhos selecionados para você, todos os dias.", cta: "Explorar", href: "?ver=tudo" },
  { img: "img/hero-casa.webp", kicker: "Só hoje", titulo: "Promo do dia", texto: "Ofertas que saem do ar às 23h59. Corre que é por tempo limitado.", cta: "Ver promos de hoje", href: "?tipo=dia" },
  { img: "img/hero-beleza.webp", kicker: "Skin Care", titulo: "Skincare e make com desconto", texto: "Os queridinhos de skincare e make com preço de achadinho.", cta: "Ver skin care", href: linkCat("Skin Care") },
];

let slideAtual = 0;
let timerHero = null;

function renderHero() {
  const slides = [
    ...(campanhaAtiva() ? [{ img: CAMPANHA.imagem, kicker: "Especial", titulo: CAMPANHA.nome, texto: CAMPANHA.texto, cta: "Ver presentes e achados", href: `?tag=${CAMPANHA.tag}`, natal: true }] : []),
    ...SLIDES_FIXOS,
  ];
  $("#hero-slides").innerHTML = slides.map((s, i) => `
    <a class="slide ${s.natal ? "slide--natal" : ""} ${i === 0 ? "ativo" : ""}" href="${s.href}" data-nav aria-hidden="${i !== 0}" tabindex="${i === 0 ? 0 : -1}">
      <img src="${s.img}" alt="" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'}>
      <div class="slide__texto">
        <span class="slide__kicker">${esc(s.kicker)}</span>
        <h2>${esc(s.titulo)}</h2>
        <p>${esc(s.texto)}</p>
        <span class="botao">${esc(s.cta)}</span>
      </div>
    </a>`).join("");
  $("#hero-pontos").innerHTML = slides.map((_, i) => `<button class="${i === 0 ? "ativo" : ""}" data-slide="${i}" aria-label="Destaque ${i + 1}"></button>`).join("");
  slideAtual = 0;
  agendarHero();
}

function irParaSlide(i) {
  const slides = document.querySelectorAll(".slide");
  if (!slides.length) return;
  slideAtual = (i + slides.length) % slides.length;
  slides.forEach((s, j) => {
    s.classList.toggle("ativo", j === slideAtual);
    s.setAttribute("aria-hidden", j !== slideAtual);
    s.tabIndex = j === slideAtual ? 0 : -1;
  });
  document.querySelectorAll("#hero-pontos button").forEach((b, j) => b.classList.toggle("ativo", j === slideAtual));
  agendarHero();
}

function agendarHero() {
  clearInterval(timerHero);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  timerHero = setInterval(() => irParaSlide(slideAtual + 1), 6000);
}

function renderCirculos() {
  const n = new Map(contar(produtos, (p) => p.categoria).map(([c, k]) => [semAcento(c), k]));
  const mini = miniaturas(categorias);
  $("#circulos").innerHTML = categorias.map((c) => `
    <a class="circulo" href="${linkCat(c.nome)}" data-nav>
      <span class="circulo__img">${mini.get(c.nome)}</span>
      <span class="circulo__nome">${esc(c.nome)}</span>
      ${n.get(semAcento(c.nome)) ? `<span class="circulo__n">${n.get(semAcento(c.nome))} ${n.get(semAcento(c.nome)) === 1 ? "oferta" : "ofertas"}</span>` : ""}
    </a>`).join("");
}

function fimDoDia() {
  const d = new Date();
  d.setHours(23, 59, 59, 999);
  return d;
}

function relogio() {
  const ms = Math.max(0, fimDoDia() - new Date());
  const h = String(Math.floor(ms / 3.6e6)).padStart(2, "0");
  const m = String(Math.floor((ms % 3.6e6) / 6e4)).padStart(2, "0");
  const s = String(Math.floor((ms % 6e4) / 1000)).padStart(2, "0");
  return `<b>${h}</b>:<b>${m}</b>:<b>${s}</b>`;
}

function linha({ titulo, sub = "", lista, href, extra = "", id }) {
  if (!lista.length) return "";
  return `
    <section class="secao secao--linha" id="linha-${id}">
      <div class="secao__cabeca">
        <div>
          <h2>${titulo}</h2>
          ${sub ? `<p class="secao__sub">${sub}</p>` : ""}
        </div>
        ${extra}
        <a class="secao__ver" href="${href}" data-nav>ver todas →</a>
      </div>
      ${trilho(lista.slice(0, 12), id)}
    </section>`;
}

function renderHome() {
  const ativos = campanhaAtiva();
  const natal = ativos ? produtos.filter(naCampanha) : [];
  const esp = $("#especial");
  esp.hidden = !ativos;
  if (ativos) {
    esp.innerHTML = `
      <div class="especial__cabeca">
        <div>
          <span class="slide__kicker">✦ Especial de fim de ano</span>
          <h2>${esc(CAMPANHA.nome)}</h2>
          <p>${esc(CAMPANHA.chamada)}</p>
        </div>
        ${natal.length ? `<a class="botao botao--natal" href="?tag=${CAMPANHA.tag}" data-nav>ver ${natal.length === 1 ? "o achado" : `os ${natal.length} achados`}</a>` : `<p class="especial__breve">Em breve: estamos selecionando os presentes</p>`}
      </div>
      ${natal.length ? trilho(natal.slice(0, 12), "natal") : ""}`;
  }

  const porTipo = (t) => produtos.filter((p) => p.tipo === t);
  const avaliados = ordenar(produtos.filter((p) => p.avaliacao_media >= 4.5), "avaliados");
  const descontos = ordenar(produtos.filter((p) => desconto(p) >= 25), "desconto");
  $("#linhas").innerHTML = produtos.length
    ? [
        linha({ id: "dia", titulo: "Promo do dia", sub: "sai do ar hoje às 23h59", lista: porTipo("dia"), href: "?tipo=dia", extra: `<p class="relogio" aria-label="tempo restante">termina em <span id="relogio">${relogio()}</span></p>` }),
        linha({ id: "semana", titulo: "Promo da semana", sub: "preço especial por 7 dias", lista: porTipo("semana"), href: "?tipo=semana" }),
        linha({ id: "descontos", titulo: "Maiores descontos", sub: "25% off ou mais", lista: descontos, href: "?ver=tudo&ordem=desconto" }),
        linha({ id: "achadinhos", titulo: "Selecionado para você", sub: "os achadinhos favoritos, sempre por aqui", lista: porTipo("achadinho"), href: "?tipo=achadinho" }),
        linha({ id: "avaliados", titulo: "Mais bem avaliados", sub: "nota 4,5 ou mais", lista: avaliados, href: "?ver=tudo&ordem=avaliados" }),
      ].join("")
    : `<section class="secao"><p class="vazio__texto">Estamos selecionando as primeiras ofertas. Volte daqui a pouquinho.</p></section>`;
  ligarSetasTrilhos();
}

function ligarSetasTrilhos() {
  document.querySelectorAll(".trilho").forEach((t) => {
    const itens = t.querySelector(".trilho__itens");
    const atualizar = () => {
      t.querySelector(".trilho__seta--ant").disabled = itens.scrollLeft < 8;
      t.querySelector(".trilho__seta--prox").disabled = itens.scrollLeft + itens.clientWidth >= itens.scrollWidth - 8;
    };
    itens.addEventListener("scroll", atualizar, { passive: true });
    atualizar();
  });
}

// ---------- listagem ----------
function tituloListagem() {
  if (estado.tag && semAcento(estado.tag) === CAMPANHA.tag) return { t: CAMPANHA.nome, s: CAMPANHA.chamada };
  if (estado.cat) return { t: estado.cat, s: "" };
  if (estado.grupo) {
    const g = menuGrupos().find((x) => x.id === estado.grupo);
    return { t: grupoPorId(estado.grupo).nome, s: g ? g.itens.map((i) => i.nome).join(" · ") : "" };
  }
  if (estado.tipo) return { t: TIPOS[estado.tipo]?.nome ?? "Ofertas", s: estado.tipo === "dia" ? "sai do ar hoje às 23h59" : estado.tipo === "semana" ? "preço especial por 7 dias" : "os favoritos da Gey" };
  if (estado.q) return { t: `Resultados para “${estado.q}”`, s: "" };
  if (estado.tag) return { t: `#${estado.tag}`, s: "" };
  return { t: "Todas as ofertas", s: "" };
}

function renderFiltros() {
  const semTipo = filtrar({ ignorar: "tipo" });
  $("#filtro-tipos").innerHTML = [["", "Todas"], ...Object.entries(TIPOS).map(([k, v]) => [k, v.nome])]
    .map(([k, nome]) => {
      const n = k ? semTipo.filter((p) => p.tipo === k).length : semTipo.length;
      return `<li><button data-tipo="${k}" class="${estado.tipo === k ? "ativo" : ""}">${esc(nome)} <span class="n">${n}</span></button></li>`;
    }).join("");

  const semLoja = filtrar({ ignorar: "loja" });
  $("#filtro-lojas").innerHTML = LOJAS.map((l) => {
    const n = semLoja.filter((p) => p[l.chave]).length;
    return `<label class="check"><input type="checkbox" value="${l.id}" ${estado.lojas.has(l.id) ? "checked" : ""}> <span class="ponto ponto--${l.id}"></span>${l.nome} <span class="n">${n}</span></label>`;
  }).join("");

  const n = new Map(contar(filtrar({ ignorar: "cat" }), (p) => p.categoria));
  const nomes = [...new Set([...categorias.map((c) => c.nome), ...n.keys()])];
  $("#filtro-cats").innerHTML = nomes
    .filter((c) => n.get(c) || semAcento(c) === semAcento(estado.cat))
    .map((c) => `<li><button data-cat="${esc(c)}" class="${semAcento(estado.cat) === semAcento(c) ? "ativo" : ""}">${esc(c)} <span class="n">${n.get(c) ?? 0}</span></button></li>`)
    .join("") || `<li class="n">nenhuma</li>`;

  const tags = contar(filtrar({ ignorar: "tag" }), (p) => p.tags).slice(0, 20);
  $("#bloco-tags").hidden = !tags.length;
  $("#filtro-tags").innerHTML = tags
    .map(([t]) => `<button data-tag="${esc(t)}" class="tag ${semAcento(estado.tag) === semAcento(t) ? "ativo" : ""}">#${esc(t)}</button>`)
    .join("");
}

function renderAtivos() {
  const chips = [];
  if (estado.q) chips.push(["q", `“${estado.q}”`]);
  if (estado.tipo) chips.push(["tipo", TIPOS[estado.tipo]?.nome]);
  if (estado.grupo) chips.push(["grupo", grupoPorId(estado.grupo).nome]);
  if (estado.cat) chips.push(["cat", estado.cat]);
  if (estado.tag) chips.push(["tag", semAcento(estado.tag) === CAMPANHA.tag ? CAMPANHA.nome : `#${estado.tag}`]);
  for (const id of estado.lojas) chips.push([`loja:${id}`, LOJAS.find((l) => l.id === id)?.nome]);
  $("#filtros-ativos").innerHTML = chips
    .map(([k, txt]) => `<button class="chip" data-remover="${esc(k)}">${esc(txt)} <span aria-hidden="true">×</span></button>`)
    .join("");
}

function renderListagem() {
  const lista = ordenar(filtrar());
  const { t, s } = tituloListagem();
  $("#titulo-listagem").textContent = t;
  $("#sub-listagem").textContent = s;
  $("#sub-listagem").hidden = !s;
  const g = estado.cat ? grupoDaCategoria(estado.cat) : null;
  const meio = g && g.id !== "mais" ? `<a href="?grupo=${g.id}" data-nav>${esc(g.nome)}</a> <span>›</span> ` : "";
  $("#trilha").innerHTML = `<a href="./" data-nav>Início</a> <span>›</span> ${meio}${esc(t)}`;
  $("#grade").innerHTML = lista.map(cartao).join("");
  $("#vazio").hidden = lista.length > 0;
  $("#vazio-titulo").textContent = estado.cat && !estado.q
    ? `Ainda não tem oferta em ${estado.cat}.`
    : "Nada por aqui com esses filtros.";
  $("#contagem").textContent = `${lista.length} ${lista.length === 1 ? "oferta" : "ofertas"}`;
  $("#ver-ofertas").textContent = `ver ${lista.length} ${lista.length === 1 ? "oferta" : "ofertas"}`;
  $("#ordem").value = estado.ordem;
  renderFiltros();
  renderAtivos();
  document.title = `${t} · Genally`;
}

// ---------- render geral ----------
function render({ historico = "replace", rolar = false } = {}) {
  const url = montarURL();
  const atual = location.search || location.pathname;
  if (historico === "push" && url !== atual) history.pushState(null, "", url);
  else if (historico !== "none") history.replaceState(null, "", url);

  const lista = emListagem();
  $("#home").hidden = lista;
  $("#listagem").hidden = !lista;
  $("#busca").value = estado.q;
  renderMenu();
  if (lista) renderListagem();
  else {
    document.title = "Genally · Curadoria de boas escolhas";
    renderHome();
  }
  if (rolar) window.scrollTo(0, 0);
}

function navegar(href) {
  const u = new URL(href, location.href);
  const p = u.searchParams;
  Object.assign(estado, {
    q: p.get("q") ?? "", cat: p.get("cat") ?? "", grupo: grupoPorId(p.get("grupo") ?? "") ? p.get("grupo") : "", tipo: p.get("tipo") ?? "", tag: p.get("tag") ?? "",
    ver: p.get("ver") ?? "", ordem: p.get("ordem") ?? "recentes", lojas: new Set((p.get("loja") ?? "").split(",").filter(Boolean)),
  });
  document.body.classList.remove("filtros-abertos");
  render({ historico: "push", rolar: true });
}

// ---------- detalhe ----------
function abrirDetalhe(id) {
  const p = produtos.find((x) => x.id === id);
  if (!p) return;
  registrar("produto", { produto_id: p.id });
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
        <p class="detalhe__trilha">${p.categoria ? `<a href="${linkCat(p.categoria)}" data-nav>${esc(p.categoria)}</a> · ` : ""}${TIPOS[p.tipo]?.nome ?? ""}</p>
        <h2>${esc(p.titulo)}</h2>
        ${p.avaliacao_media ? `<p class="nota"><span class="estrelas">${estrelas(p.avaliacao_media)}</span> ${String(p.avaliacao_media).replace(".", ",")} <span class="nota__total">(${milhar(p.avaliacao_total ?? 0)} avaliações)</span></p>` : ""}
        <p class="preco preco--grande">${off ? `<s>${dinheiro(p.preco_original)}</s>` : ""}<strong>${dinheiro(p.preco)}</strong>${off ? ` <span class="off">-${off}%</span>` : ""}</p>
        <p class="visto">Preço conferido em ${quando(p.preco_atualizado_em)}. Pode mudar a qualquer momento e variar entre as lojas.</p>
        <p class="detalhe__onde">Escolha onde comprar</p>
        <div class="detalhe__botoes">${lojasDoProduto(p).map((l) => botaoLoja(p, l)).join("")}</div>
        <p class="detalhe__seguro">Você compra direto na loja, pelo mesmo preço e com a garantia dela.</p>
        ${p.descricao ? `<details class="descricao" open><summary>Descrição</summary><p>${esc(p.descricao).replace(/\n/g, "<br>")}</p></details>` : ""}
        ${p.tags?.length ? `<div class="tags tags--detalhe">${p.tags.map((t) => `<a class="tag" href="?tag=${encodeURIComponent(t)}" data-nav>#${esc(t)}</a>`).join("")}</div>` : ""}
      </div>
    </div>`;
  d.showModal();
}

// ---------- eventos ----------
function ligar() {
  $("#form-busca").addEventListener("submit", (e) => {
    e.preventDefault();
    const q = $("#busca").value.trim();
    if (!q) return;
    Object.assign(estado, { q, cat: "", tipo: "", tag: "", ver: "", lojas: new Set() });
    $("#busca").blur();
    render({ historico: "push", rolar: true });
  });
  let t;
  $("#busca").addEventListener("input", () => {
    if (!emListagem() && !$("#busca").value.trim()) return;
    clearTimeout(t);
    t = setTimeout(() => {
      estado.q = $("#busca").value.trim();
      render();
    }, 250);
  });

  $("#ordem").addEventListener("change", (e) => {
    estado.ordem = e.target.value;
    render();
  });

  document.addEventListener("click", (e) => {
    if (menuAberto && !e.target.closest("#menu-cats")) fecharMenu();
    const alvo = e.target.closest("button, a");
    if (!alvo) return;
    if (alvo.dataset.menu) {
      clearTimeout(esperaMenu);
      // clique logo depois de o mouse abrir o painel não fecha (era a mesma intenção)
      if (alvo.dataset.menu === menuAberto && Date.now() - menuAbertoEm < 700) return;
      menuAbertoEm = 0;
      return abrirMenu(alvo.dataset.menu === menuAberto ? "" : alvo.dataset.menu);
    }
    if (alvo.matches("a.comprar")) return registrar("clique", { produto_id: alvo.dataset.produto, loja: alvo.dataset.loja });

    if (alvo.matches("a[data-nav]") && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
      e.preventDefault();
      if ($("#detalhe").open) $("#detalhe").close();
      return navegar(alvo.getAttribute("href"));
    }
    if (alvo.dataset.slide !== undefined) return irParaSlide(Number(alvo.dataset.slide));
    if (alvo.id === "hero-ant") return irParaSlide(slideAtual - 1);
    if (alvo.id === "hero-prox") return irParaSlide(slideAtual + 1);
    if (alvo.dataset.rolar) {
      const itens = alvo.closest(".trilho").querySelector(".trilho__itens");
      return itens.scrollBy({ left: Number(alvo.dataset.rolar) * itens.clientWidth * 0.9, behavior: "smooth" });
    }
    if (alvo.dataset.cat !== undefined) {
      estado.cat = semAcento(estado.cat) === semAcento(alvo.dataset.cat) ? "" : alvo.dataset.cat;
      return render();
    }
    if (alvo.dataset.tipo !== undefined) {
      estado.tipo = alvo.dataset.tipo;
      return render();
    }
    if (alvo.dataset.tag !== undefined) {
      estado.tag = semAcento(estado.tag) === semAcento(alvo.dataset.tag) ? "" : alvo.dataset.tag;
      return render();
    }
    if (alvo.dataset.remover) {
      const k = alvo.dataset.remover;
      if (k.startsWith("loja:")) estado.lojas.delete(k.slice(5));
      else estado[k] = "";
      if (!emListagem()) estado.ver = "tudo";
      return render();
    }
    if (alvo.classList.contains("card__abrir")) return abrirDetalhe(alvo.dataset.id);
    if (alvo.classList.contains("detalhe__fechar")) return $("#detalhe").close();
    if (alvo.dataset.foto) {
      $(".galeria__principal").src = alvo.dataset.foto;
      document.querySelectorAll(".galeria__miniaturas button").forEach((b) => b.classList.toggle("ativo", b === alvo));
      return;
    }
    if (alvo.id === "limpar") {
      Object.assign(estado, { q: "", cat: "", grupo: "", tipo: "", tag: "", lojas: new Set(), ver: "tudo" });
      document.body.classList.remove("filtros-abertos");
      return render();
    }
    if (alvo.id === "abrir-filtros") return document.body.classList.add("filtros-abertos");
    if (alvo.id === "fechar-filtros" || alvo.id === "ver-ofertas") return document.body.classList.remove("filtros-abertos");
  });

  // Menu: no computador abre ao passar o mouse; no celular, ao tocar
  const menu = $("#menu-cats");
  menu.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse") return;
    const b = e.target.closest("[data-menu]");
    clearTimeout(esperaMenu);
    if (b && b.dataset.menu !== menuAberto) esperaMenu = setTimeout(() => { menuAbertoEm = Date.now(); abrirMenu(b.dataset.menu); }, 120);
  });
  menu.addEventListener("pointerleave", (e) => {
    if (e.pointerType !== "mouse") return;
    clearTimeout(esperaMenu);
    esperaMenu = setTimeout(fecharMenu, 250);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && menuAberto) {
      const b = document.querySelector(`[data-menu="${menuAberto}"]`);
      fecharMenu();
      b?.focus();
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

  window.addEventListener("popstate", () => {
    lerURL();
    render({ historico: "none" });
  });

  // relógio da promo do dia
  setInterval(() => {
    const r = document.getElementById("relogio");
    if (r) r.innerHTML = relogio();
  }, 1000);

  // mensagens da barra de aviso
  const avisos = [
    "Boas escolhas, sempre · ofertas novas todos os dias",
    "Você escolhe a loja: Mercado Livre, Amazon, Shopee ou TikTok Shop",
    "Mesmo preço da loja, sem taxa nenhuma pra você",
  ];
  if (campanhaAtiva()) avisos.unshift(`Especial ${CAMPANHA.nome} · presentes e achados para as festas`);
  let i = 0;
  $("#barra-aviso").textContent = avisos[0];
  setInterval(() => {
    i = (i + 1) % avisos.length;
    const el = $("#barra-aviso");
    el.classList.add("trocando");
    setTimeout(() => {
      el.textContent = avisos[i];
      el.classList.remove("trocando");
    }, 300);
  }, 5000);
}

async function iniciar() {
  registrar("visita");
  agendarComunidade();
  $("#aviso-demo").hidden = !modoDemo;
  $("#ano").textContent = new Date().getFullYear();
  lerURL();
  ligar();
  renderHero();
  $("#linhas").innerHTML = `<section class="secao"><p class="carregando">carregando ofertas…</p></section>`;
  $("#grade").innerHTML = `<p class="carregando">carregando ofertas…</p>`;
  try {
    const [lista, cats] = await Promise.all([listarVitrine(), listarCategorias()]);
    produtos = lista.map((p) => ({ ...p, _busca: textoBusca(p) }));
    categorias = cats;
  } catch (e) {
    console.error(e);
    const erro = `<p class="carregando">Não consegui carregar as ofertas. Tente de novo em instantes.</p>`;
    $("#linhas").innerHTML = `<section class="secao">${erro}</section>`;
    $("#grade").innerHTML = erro;
    return;
  }
  renderCirculos();
  render();
}

iniciar();
