// Métricas da vitrine: visitas, produtos abertos e cliques nos botões das lojas (aparecem no Dash do painel).
// Nada pessoal: só um código aleatório por navegador para contar pessoas únicas e a origem da visita.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js?v=1c66140411";

const demo = !SUPABASE_URL || !SUPABASE_ANON_KEY;
export const CHAVE_EVENTOS_DEMO = "genally-eventos-demo";

function guardado(armazem, chave, gerar) {
  try {
    let v = armazem.getItem(chave);
    if (!v) { v = gerar(); armazem.setItem(chave, v); }
    return v;
  } catch {
    return gerar(); // navegação privada sem armazenamento: conta mesmo assim
  }
}

const visitante = () => guardado(localStorage, "genally-visitante", () =>
  (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/-/g, "").slice(0, 32));

// De onde veio a visita: ?utm_source= / ?origem= no link, app onde abriu ou site anterior
export function descobrirOrigem(url = location.href, referrer = document.referrer, ua = navigator.userAgent) {
  const p = new URL(url).searchParams;
  const marcada = (p.get("utm_source") || p.get("origem") || p.get("ref") || "").trim();
  if (marcada) return nomeDaOrigem(marcada) ?? marcada.slice(0, 40);
  if (/Instagram/i.test(ua)) return "Instagram";
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return "Facebook";
  if (/musical_ly|BytedanceWebview|TikTok/i.test(ua)) return "TikTok";
  if (/WhatsApp/i.test(ua)) return "WhatsApp";
  if (!referrer) return "Direto";
  let host = "";
  try { host = new URL(referrer).hostname.replace(/^www\./, ""); } catch { return "Direto"; }
  if (host === location.hostname) return "Direto";
  return nomeDaOrigem(host) ?? host.slice(0, 40);
}

function nomeDaOrigem(t) {
  const s = t.toLowerCase();
  if (/insta|^ig$/.test(s)) return "Instagram";
  if (/whats|wa\.me|^wa$|^zap$/.test(s)) return "WhatsApp";
  if (/tiktok/.test(s)) return "TikTok";
  if (/facebook|^fb$|fb\.com/.test(s)) return "Facebook";
  if (/google/.test(s)) return "Google";
  if (/youtube|youtu\.be/.test(s)) return "YouTube";
  if (/pinterest|pin\.it/.test(s)) return "Pinterest";
  if (/(^|\.)t\.co$|twitter|^x\.com$/.test(s)) return "X (Twitter)";
  if (/telegram|t\.me/.test(s)) return "Telegram";
  return null;
}

const origem = () => guardado(sessionStorage, "genally-origem", () => descobrirOrigem());

// A Gey olhando a própria loja (logada no painel neste navegador) não entra na conta
function ehAdmin() {
  try {
    if (localStorage.getItem("genally-nao-contar")) return true;
    return Object.keys(localStorage).some((k) => /^sb-.+-auth-token$/.test(k));
  } catch {
    return false;
  }
}

export function registrar(tipo, extra = {}) {
  if (ehAdmin() || navigator.webdriver && !demo) return;
  const evento = {
    tipo,
    visitante: visitante(),
    origem: origem(),
    pagina: (location.pathname + location.search).slice(0, 160),
    produto_id: extra.produto_id ?? null,
    loja: extra.loja ?? null,
  };
  if (demo) {
    try {
      const lista = JSON.parse(localStorage.getItem(CHAVE_EVENTOS_DEMO) || "[]");
      lista.push({ ...evento, criado_em: new Date().toISOString() });
      localStorage.setItem(CHAVE_EVENTOS_DEMO, JSON.stringify(lista.slice(-3000)));
    } catch { /* sem espaço: ignora */ }
    return;
  }
  // keepalive: o clique no botão da loja abre outra aba e o registro não pode se perder
  fetch(`${SUPABASE_URL}/rest/v1/eventos`, {
    method: "POST",
    keepalive: true,
    headers: {
      apikey: SUPABASE_ANON_KEY,
      authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      "content-type": "application/json",
      prefer: "return=minimal",
    },
    body: JSON.stringify(evento),
  }).catch(() => { /* métrica nunca atrapalha a loja */ });
}
