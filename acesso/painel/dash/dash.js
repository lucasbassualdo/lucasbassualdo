import { sessaoAtual, lerDash, faltaSetupMetricas } from "../../../dados.js?v=1c66140411";
import { LOJAS } from "../../../comum.js?v=1c66140411";

const $ = (s) => document.querySelector(s);
const COR = { visitantes: "#9B3B4E", cliques: "#C8742A" }; // validadas (contraste e daltonismo) com o validador de paleta
const num = (n) => Number(n || 0).toLocaleString("pt-BR");
const pct = (a, b) => (b ? `${((a / b) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "–");
const dataCurta = (iso) => { const [, m, d] = iso.split("-"); return `${d}/${m}`; };
const dataLonga = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short", timeZone: "UTC" });
const NOME_LOJA = Object.fromEntries(LOJAS.map((l) => [l.id, l.nome]));
const el = (tag, cls, texto) => { const e = document.createElement(tag); if (cls) e.className = cls; if (texto != null) e.textContent = texto; return e; };

let dados = null;
let dias = 30;

async function iniciar() {
  let user = null;
  try {
    user = await sessaoAtual();
  } catch (e) {
    console.error(e);
    $("#d-erro").textContent = "Não consegui conectar agora. Confira a internet e recarregue a página.";
    $("#d-erro").hidden = false;
    return;
  }
  if (!user) { $("#d-sem-login").hidden = false; return; }
  await carregar();
}

async function carregar() {
  document.body.classList.add("d-carregando");
  try {
    dados = await lerDash(dias);
    $("#d-exemplo").hidden = !dados.exemplo;
    $("#d-conteudo").hidden = false;
    renderResumo();
    renderPeriodo();
  } catch (e) {
    console.error(e);
    if (faltaSetupMetricas(e)) $("#d-setup").hidden = false;
    else { $("#d-erro").textContent = "Não consegui carregar os números agora. Tente de novo em instantes."; $("#d-erro").hidden = false; }
  } finally {
    document.body.classList.remove("d-carregando");
  }
}

// ---------- resumo: hoje / semana / mês ----------
function renderResumo() {
  const r = dados.resumo;
  const linhas = [
    ["Visitantes", "visitantes"],
    ["Acessos", "acessos"],
    ["Produtos abertos", "vistos"],
    ["Cliques nas lojas", "cliques"],
  ];
  const caixa = $("#d-resumo-linhas");
  caixa.replaceChildren();
  for (const [rotulo, k] of linhas) {
    const linha = el("div", "d-linha"); linha.setAttribute("role", "row");
    const nome = el("span", "d-linha__nome", rotulo); nome.setAttribute("role", "rowheader");
    linha.append(nome);
    for (const p of ["hoje", "semana", "mes"]) {
      const c = el("span", "d-valor"); c.setAttribute("role", "cell");
      c.append(el("strong", null, num(r[p][k])));
      if (p === "hoje") c.append(el("small", null, `ontem ${num(r.ontem[k])}`));
      linha.append(c);
    }
    caixa.append(linha);
  }
  const taxa = el("div", "d-linha"); taxa.setAttribute("role", "row");
  const nome = el("span", "d-linha__nome", "Taxa de clique"); nome.setAttribute("role", "rowheader");
  nome.append(el("small", null, "cliques ÷ visitantes"));
  taxa.append(nome);
  for (const p of ["hoje", "semana", "mes"]) {
    const c = el("span", "d-valor"); c.setAttribute("role", "cell");
    c.append(el("strong", null, pct(r[p].cliques, r[p].visitantes)));
    taxa.append(c);
  }
  caixa.append(taxa);
  $("#d-atualizado").textContent = `atualizado às ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
}

// ---------- período escolhido ----------
function renderPeriodo() {
  const p = dados.resumo.periodo;
  $("#d-total-visitantes").textContent = `${num(p.visitantes)} visitantes e ${num(p.acessos)} acessos em ${dias === 1 ? "1 dia" : `${dias} dias`}`;
  $("#d-total-cliques").textContent = `${num(p.cliques)} cliques · ${num(p.vistos)} produtos abertos`;
  grafico($("#g-visitantes"), "visitantes", "visitantes");
  grafico($("#g-cliques"), "cliques", "cliques");
  tabelaDias();
  barras($("#d-produtos"), dados.produtos.filter((x) => x.cliques || x.vistos).map((x) => ({ nome: x.titulo, valor: x.cliques, dica: `${num(x.cliques)} cliques · aberto ${num(x.vistos)} vezes` })), "Nenhum clique em produto neste período ainda.");
  barras($("#d-lojas"), dados.lojas.map((x) => ({ nome: NOME_LOJA[x.loja] ?? x.loja, valor: x.cliques, dica: `${num(x.cliques)} cliques` })), "Nenhum clique nas lojas neste período ainda.");
  barras($("#d-origens"), dados.origens.map((x) => ({ nome: x.origem, valor: x.visitantes, dica: `${num(x.visitantes)} visitantes` })), "Nenhuma visita neste período ainda.");
}

function tabelaDias() {
  const tb = $("#d-tabela-dias tbody");
  tb.replaceChildren(...[...dados.diario].reverse().map((d) => {
    const tr = el("tr");
    tr.append(el("td", null, dataLonga(d.dia)), ...["visitantes", "acessos", "vistos", "cliques"].map((k) => el("td", null, num(d[k]))));
    return tr;
  }));
}

// Barras horizontais: uma cor só (uma série), valor na ponta
function barras(lista, itens, vazio) {
  lista.replaceChildren();
  if (!itens.length) { lista.append(el("li", "d-vazio", vazio)); return; }
  const max = Math.max(...itens.map((i) => i.valor), 1);
  for (const i of itens) {
    const li = el("li");
    li.title = i.dica;
    li.tabIndex = 0;
    li.setAttribute("aria-label", `${i.nome}: ${i.dica}`);
    const trilho = el("span", "d-barras__trilho");
    const barra = el("i");
    barra.style.width = `${Math.max((i.valor / max) * 100, i.valor ? 2 : 0)}%`;
    trilho.append(barra, el("b", null, num(i.valor)));
    li.append(el("span", "d-barras__nome", i.nome), trilho);
    lista.append(li);
  }
}

// ---------- gráfico de linha com área (SVG), cruz que acompanha o dedo/mouse ----------
const NS = "http://www.w3.org/2000/svg";
const svgEl = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };

function tetoBonito(v) {
  if (v <= 4) return 4;
  const pot = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * pot >= v) return m * pot;
  return 10 * pot;
}

function grafico(caixa, chave, unidade) {
  const serie = dados.diario;
  const cor = COR[chave];
  const L = Math.max(caixa.clientWidth, 260), A = 190;
  const m = { t: 14, r: 44, b: 26, l: 38 };
  const w = L - m.l - m.r, h = A - m.t - m.b;
  const teto = tetoBonito(Math.max(...serie.map((d) => d[chave]), 1));
  const x = (i) => m.l + (serie.length === 1 ? w / 2 : (i / (serie.length - 1)) * w);
  const y = (v) => m.t + h - (v / teto) * h;

  const svg = svgEl("svg", { viewBox: `0 0 ${L} ${A}`, width: L, height: A, role: "img", tabindex: "0",
    "aria-label": `${unidade} por dia: de ${num(Math.min(...serie.map((d) => d[chave])))} a ${num(Math.max(...serie.map((d) => d[chave])))}. Use as setas para ver cada dia.` });

  // grade e eixo (linhas finas, sólidas, discretas)
  for (const t of [0, teto / 2, teto]) {
    svg.append(svgEl("line", { x1: m.l, x2: m.l + w, y1: y(t), y2: y(t), class: "d-grade" }));
    const tx = svgEl("text", { x: m.l - 8, y: y(t) + 4, "text-anchor": "end", class: "d-eixo" }); tx.textContent = num(t); svg.append(tx);
  }
  const marcas = serie.length <= 7 ? serie.map((_, i) => i) : [0, Math.floor((serie.length - 1) / 2), serie.length - 1];
  for (const i of marcas) {
    const tx = svgEl("text", { x: x(i), y: A - 6, "text-anchor": serie.length === 1 ? "middle" : i === 0 ? "start" : i === serie.length - 1 ? "end" : "middle", class: "d-eixo" });
    tx.textContent = dataCurta(serie[i].dia); svg.append(tx);
  }

  // área (10%) + linha (2px)
  const pontos = serie.map((d, i) => `${x(i).toFixed(1)},${y(d[chave]).toFixed(1)}`);
  svg.append(svgEl("path", { d: `M${x(0)},${y(0)} L${pontos.join(" L")} L${x(serie.length - 1)},${y(0)} Z`, fill: cor, "fill-opacity": 0.1 }));
  svg.append(svgEl("polyline", { points: pontos.join(" "), fill: "none", stroke: cor, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }));

  // ponto final com anel e valor na ponta
  const ult = serie.length - 1;
  svg.append(svgEl("circle", { cx: x(ult), cy: y(serie[ult][chave]), r: 4, fill: cor, stroke: "#fff", "stroke-width": 2 }));
  const fim = svgEl("text", { x: x(ult) + 8, y: y(serie[ult][chave]) + 4, class: "d-fim" }); fim.textContent = num(serie[ult][chave]); svg.append(fim);

  // cruz + ponto de leitura
  const cruz = svgEl("line", { y1: m.t, y2: m.t + h, class: "d-cruz", visibility: "hidden" });
  const marcador = svgEl("circle", { r: 5, fill: cor, stroke: "#fff", "stroke-width": 2, visibility: "hidden" });
  svg.append(cruz, marcador);
  const area = svgEl("rect", { x: m.l, y: 0, width: w, height: A, fill: "transparent" });
  svg.append(area);

  const dica = el("div", "d-dica-flutuante"); dica.hidden = true;
  caixa.replaceChildren(svg, dica);

  let atual = -1;
  const mostrar = (i) => {
    atual = Math.max(0, Math.min(ult, i));
    const d = serie[atual];
    cruz.setAttribute("x1", x(atual)); cruz.setAttribute("x2", x(atual)); cruz.setAttribute("visibility", "visible");
    marcador.setAttribute("cx", x(atual)); marcador.setAttribute("cy", y(d[chave])); marcador.setAttribute("visibility", "visible");
    dica.replaceChildren(el("strong", null, `${num(d[chave])} ${unidade}`),
      el("span", null, chave === "visitantes" ? `${num(d.acessos)} acessos` : `${num(d.vistos)} produtos abertos`),
      el("small", null, dataLonga(d.dia)));
    dica.hidden = false;
    const px = (x(atual) / L) * caixa.clientWidth;
    dica.style.left = `${Math.min(Math.max(px, 70), caixa.clientWidth - 70)}px`;
  };
  const esconder = () => { cruz.setAttribute("visibility", "hidden"); marcador.setAttribute("visibility", "hidden"); dica.hidden = true; };
  const indice = (ev) => {
    const r = svg.getBoundingClientRect();
    const px = ((ev.clientX - r.left) / r.width) * L;
    return serie.length === 1 ? 0 : Math.round(((px - m.l) / w) * (serie.length - 1));
  };
  area.addEventListener("pointermove", (ev) => mostrar(indice(ev)));
  area.addEventListener("pointerdown", (ev) => mostrar(indice(ev)));
  svg.addEventListener("pointerleave", esconder);
  svg.addEventListener("blur", esconder);
  svg.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowRight" || ev.key === "ArrowLeft") { ev.preventDefault(); mostrar((atual < 0 ? ult : atual) + (ev.key === "ArrowRight" ? 1 : -1)); }
    if (ev.key === "Escape") esconder();
  });
}

// ---------- filtro de período ----------
document.querySelectorAll("[data-dias]").forEach((b) => b.addEventListener("click", async () => {
  dias = Number(b.dataset.dias);
  document.querySelectorAll("[data-dias]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  await carregar();
}));

let espera;
addEventListener("resize", () => { clearTimeout(espera); espera = setTimeout(() => dados && renderPeriodo(), 150); });

iniciar();
