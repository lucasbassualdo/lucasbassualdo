import { LP } from "./config.js?v=e31708a0f7";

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

// Checkout: link de pagamento; sem ele, WhatsApp; sem os dois, leva até a oferta
const msg = encodeURIComponent("Oi! Quero garantir minha loja de achadinhos na condição de fundadora ✦");
const destino = LP.checkout || (LP.whatsapp ? `https://wa.me/${LP.whatsapp}?text=${msg}` : "#preco");
$$("[data-checkout]").forEach((a) => {
  a.href = destino;
  if (destino.startsWith("http")) { a.target = "_blank"; a.rel = "noopener"; }
});
if (!LP.checkout && !LP.whatsapp && /^(localhost|127\.)/.test(location.hostname)) console.warn("LP: preencha checkout ou whatsapp em plataforma/config.js");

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
