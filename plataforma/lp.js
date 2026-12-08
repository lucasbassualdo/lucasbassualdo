import { LP } from "./config.js?v=667f08f655";

const $$ = (s) => [...document.querySelectorAll(s)];
const real = (v) => "R$ " + v.toLocaleString("pt-BR", { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 });
const fim = new Date(LP.prazo);
const encerrada = () => Date.now() >= fim.getTime() || LP.vagasRestantes <= 0;

// Preços e vagas: sempre os valores reais do config.js
const precoAgora = encerrada() ? LP.implantacaoDepois : LP.implantacao;
$$("[data-preco-implantacao]").forEach((e) => (e.textContent = real(precoAgora)));
$$("[data-preco-depois]").forEach((e) => { e.textContent = real(LP.implantacaoDepois); e.hidden = encerrada(); });
$$("[data-preco-mensal]").forEach((e) => (e.textContent = real(LP.mensalidade)));
const vagas = Math.max(0, LP.vagasRestantes);
const textoVagas = vagas === 0 ? "vagas de fundadora esgotadas" : vagas === 1 ? "última vaga de fundadora" : `restam ${vagas} de ${LP.vagasTotal} vagas`;
$$("[data-vagas]").forEach((e) => (e.textContent = textoVagas));
$$("[data-vagas-curto]").forEach((e) => (e.textContent = vagas));
$$("[data-prazo-texto]").forEach((e) => (e.textContent = fim.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" })));
$$("[data-loja-exemplo]").forEach((e) => (e.href = LP.lojaExemplo));

if (encerrada()) {
  document.body.classList.add("lp-encerrada");
  $$(".urgencia > span:first-child").forEach((e) => (e.innerHTML = `Condição de fundadora encerrada · implantação <strong>${real(LP.implantacaoDepois)}</strong>`));
  $$(".oferta__faixa").forEach((e) => (e.textContent = "condição de fundadora encerrada"));
}

// Botões de compra: abrem o formulário de consultoria; ao enviar, cópia por e-mail (Web3Forms) e WhatsApp
const dlg = document.getElementById("form-lead");
const form = dlg.querySelector("form");
const erro = form.querySelector(".form-lead__erro");
$$("[data-checkout]").forEach((a) => {
  a.href = "#preco";
  a.addEventListener("click", (ev) => { ev.preventDefault(); erro.hidden = true; dlg.showModal(); form.nome.focus(); });
});
dlg.querySelector("[data-fechar]").addEventListener("click", () => dlg.close());
dlg.addEventListener("click", (ev) => { if (ev.target === dlg) dlg.close(); });
form.whatsapp.addEventListener("input", () => {
  const d = form.whatsapp.value.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "").slice(0, 11);
  form.whatsapp.value = d.length > 6 ? `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}` : d.length > 2 ? `(${d.slice(0, 2)}) ${d.slice(2)}` : d;
});

form.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const v = Object.fromEntries(["nome", "whatsapp", "email", "nicho"].map((k) => [k, form[k].value.trim()]));
  v.afiliado = form.afiliado.value;
  const falta = !v.nome ? "o seu nome" : v.whatsapp.replace(/\D/g, "").length < 10 ? "um WhatsApp com DDD" : !v.email || !form.email.checkValidity() ? "um e-mail válido" : !v.nicho ? "o seu nicho" : !v.afiliado ? "se já trabalhou com afiliado" : "";
  if (falta) { erro.textContent = `Falta preencher ${falta}.`; erro.hidden = false; return; }
  const botao = form.querySelector("[type=submit]");
  botao.disabled = true; botao.textContent = "Enviando…";

  if (LP.emailChave) {
    // Espera no máximo 4s: o e-mail é só a cópia, o WhatsApp não pode ficar esperando
    const envio = fetch("https://api.web3forms.com/submit", {
      method: "POST", keepalive: true, headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ access_key: LP.emailChave, subject: `Novo lead E-commerce de Afiliados: ${v.nome}`, from_name: "E-commerce de Afiliados",
        Nome: v.nome, WhatsApp: v.whatsapp, "E-mail": v.email, Nicho: v.nicho, "Já trabalhou com afiliado": v.afiliado,
        "Chamar no WhatsApp": `https://wa.me/55${v.whatsapp.replace(/\D/g, "")}` }),
    }).catch((e) => console.warn("cópia por e-mail falhou", e));
    await Promise.race([envio, new Promise((r) => setTimeout(r, 4000))]);
  }

  const texto = `Oi! Quero a minha loja no E-commerce de Afiliados ✦\n\n*Nome:* ${v.nome}\n*WhatsApp:* ${v.whatsapp}\n*E-mail:* ${v.email}\n*Nicho:* ${v.nicho}\n*Já trabalhei com afiliado:* ${v.afiliado}`;
  location.href = `https://wa.me/${LP.whatsapp}?text=${encodeURIComponent(texto)}`;
  setTimeout(() => { botao.disabled = false; botao.textContent = "Enviar e falar no WhatsApp"; }, 3000);
});

// Contagem regressiva até o fim da condição
const dois = (n) => String(n).padStart(2, "0");
function tick() {
  let s = Math.max(0, Math.floor((fim - Date.now()) / 1000));
  const d = Math.floor(s / 86400); s %= 86400;
  const h = Math.floor(s / 3600); s %= 3600;
  const m = Math.floor(s / 60); s %= 60;
  $$("[data-contador]").forEach((el) => {
    const b = el.querySelectorAll("b");
    [d, h, m, s].forEach((v, i) => (b[i].textContent = dois(v)));
  });
  const curto = d > 0 ? `${d}d ${dois(h)}h ${dois(m)}min` : `${dois(h)}:${dois(m)}:${dois(s)}`;
  $$("[data-contador-curto]").forEach((e) => (e.textContent = encerrada() ? "" : `termina em ${curto}`));
}
tick();
setInterval(tick, 1000);

// CTA fixo do celular: aparece depois do topo e some quando a oferta está na tela
const fixo = document.getElementById("cta-fixo");
let ofertaVisivel = false;
const atualizarFixo = () => fixo.classList.toggle("ativo", scrollY > 500 && !ofertaVisivel);
new IntersectionObserver(([e]) => { ofertaVisivel = e.isIntersecting; atualizarFixo(); }).observe(document.querySelector(".oferta"));
addEventListener("scroll", atualizarFixo, { passive: true });

// Entrada suave das seções
const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("visto"); io.unobserve(e.target); } }), { threshold: 0.12 });
$$(".secao, .lojas-faixa").forEach((s) => { s.classList.add("surge"); io.observe(s); });

// Estilos interativos: tocar num estilo troca cores, fonte e produtos do celular de exemplo
const ESTILOS = [
  { loja: "Achados da Ana", a: "#7A2E35", b: "#F6EEDC", c: "#C9A27A", serif: true, menu: ["✦ Natal", "Moda", "Bolsas", "Óculos", "Calçados"],
    prods: [["vestido", "Vestido longo cetim", 189.9, 117.9, "ml"], ["bolsa", "Bolsa estruturada", 259.9, 179.9, "amz"], ["oculos", "Óculos tartaruga", 149.9, 89.9, "shp"], ["tenis", "Tênis branco casual", 199.9, 149.9, "ttk"]] },
  { loja: "Glow da Bia", a: "#C2577A", b: "#FCEFF2", c: "#F2B8C6", serif: false, menu: ["✦ Glow", "Skin Care", "Make Up", "Perfumaria", "Cabelo"],
    prods: [["serum", "Sérum vitamina C", 89.9, 53.9, "shp"], ["paleta", "Paleta de sombras", 99.9, 64.9, "ttk"], ["perfume", "Perfume floral", 319.9, 249.9, "amz"], ["bolsa", "Necessaire couro", 129.9, 84.9, "ml"]] },
  { loja: "Casa da Lu", a: "#3E3A36", b: "#F4EFE8", c: "#CDBFAE", serif: false, menu: ["✦ Novidades", "Decoração", "Cozinha", "Iluminação", "Organização"],
    prods: [["luminaria", "Luminária de mesa", 219.9, 159.9, "amz"], ["panelas", "Panelas cerâmica", 499.9, 359.9, "ml"], ["airfryer", "Air fryer 5L", 429.9, 296.9, "amz"], ["bolsa", "Cesto organizador", 89.9, 59.9, "shp"]] },
  { loja: "Cozinha da Mari", a: "#3F6B4E", b: "#EEF3EC", c: "#A9C4A5", serif: true, menu: ["✦ Ofertas", "Cozinha", "Eletros", "Bem-estar", "Mesa"],
    prods: [["panelas", "Jogo de panelas", 499.9, 359.9, "ml"], ["airfryer", "Air fryer digital", 429.9, 296.9, "amz"], ["luminaria", "Luminária aconchego", 219.9, 159.9, "shp"], ["serum", "Óleo essencial", 69.9, 44.9, "ttk"]] },
  { loja: "Maison Clara", a: "#111111", b: "#F5F5F2", c: "#D4AF37", serif: true, menu: ["✦ Luxo", "Perfumaria", "Relógios", "Bolsas", "Óculos"],
    prods: [["perfume", "Eau de parfum 100ml", 459.9, 359.9, "amz"], ["relogio", "Smartwatch preto", 899.9, 649.9, "ml"], ["oculos", "Óculos de sol", 299.9, 219.9, "shp"], ["bolsa", "Bolsa de couro", 389.9, 289.9, "ml"]] },
  { loja: "Tech da Duda", a: "#2446A8", b: "#EEF2FB", c: "#8FB0F2", serif: false, menu: ["✦ Black", "Fones", "Smartwatch", "Casa", "Games"],
    prods: [["fone", "Fone sem fio", 329.9, 229.9, "amz"], ["relogio", "Smartwatch sport", 599.9, 399.9, "ml"], ["airfryer", "Air fryer smart", 529.9, 389.9, "amz"], ["tenis", "Tênis de corrida", 349.9, 249.9, "shp"]] },
];
const BOTAO = { ml: "Comprar no Mercado Livre", amz: "Comprar na Amazon", shp: "Comprar na Shopee", ttk: "Comprar no TikTok" };
const demo = document.getElementById("demo-loja");
const botoesEstilo = $$("[data-estilo]");
const preco = (v) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2 });

function mostrarEstilo(i) {
  const e = ESTILOS[i];
  Object.entries({ "--a": e.a, "--b": e.b, "--c": e.c }).forEach(([k, v]) => demo.style.setProperty(k, v));
  demo.style.setProperty("--f", e.serif ? "var(--serif)" : "var(--sans)");
  demo.innerHTML = `
    <div class="mk-topo"><span class="mk-marca">${e.loja}</span><span class="mk-busca">O que você procura hoje?</span></div>
    <div class="mk-menu">${e.menu.map((m, j) => (j ? `<span>${m}</span>` : `<b>${m}</b>`)).join("")}</div>
    <p class="mk-titulo">Promo do dia <span>termina em <b>05</b>:<b>42</b>:<b>18</b></span></p>
    <div class="mk-grade">${e.prods.map(([img, nome, de, por, loja]) => `
      <div class="mk-card"><div class="mk-foto" style="background-image:url(img/produto-${img}.webp)"><i>-${Math.round((1 - por / de) * 100)}%</i></div>
      <p>${nome}</p><s>R$ ${preco(de)}</s><b>R$ ${preco(por)}</b><em class="${loja}">${BOTAO[loja]}</em></div>`).join("")}
    </div>`;
  demo.classList.remove("troca"); void demo.offsetWidth; demo.classList.add("troca");
  botoesEstilo.forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.estilo === i)));
}

if (demo) {
  let atual = 0, giro = null;
  mostrarEstilo(0);
  // Pré-carrega as fotos para a troca ser instantânea
  ESTILOS.flatMap((e) => e.prods.map((p) => p[0])).forEach((n) => (new Image().src = `img/produto-${n}.webp`));
  botoesEstilo.forEach((b) => b.addEventListener("click", () => { clearInterval(giro); giro = "parado"; mostrarEstilo((atual = +b.dataset.estilo)); }));
  // Enquanto ninguém tocou, os estilos se alternam sozinhos quando a seção está na tela
  const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches;
  new IntersectionObserver(([en]) => {
    if (giro === "parado" || calmo) return;
    if (en.isIntersecting && !giro) giro = setInterval(() => mostrarEstilo((atual = (atual + 1) % ESTILOS.length)), 3200);
    if (!en.isIntersecting && giro) { clearInterval(giro); giro = null; }
  }, { threshold: 0.4 }).observe(document.querySelector(".estilos-palco"));
}
