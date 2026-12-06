// Utilidades compartilhadas entre vitrine e painel.

export const LOJAS = [
  { chave: "link_ml", id: "ml", nome: "Mercado Livre", botao: "Comprar no Mercado Livre", dominios: /(^|\.)(mercadoli(vre|bre)\.com(\.br)?|meli\.la)$/ },
  { chave: "link_amazon", id: "amazon", nome: "Amazon", botao: "Comprar na Amazon", dominios: /(^|\.)(amazon\.com(\.br)?|amzn\.to|a\.co)$/ },
  { chave: "link_shopee", id: "shopee", nome: "Shopee", botao: "Comprar na Shopee", dominios: /(^|\.)(shopee\.com\.br|shp\.ee)$/ },
  { chave: "link_tiktok", id: "tiktok", nome: "TikTok Shop", botao: "Comprar no TikTok", dominios: /(^|\.)tiktok\.com$/ },
];

export const TIPOS = {
  dia: { nome: "Promo do dia", curto: "do dia" },
  semana: { nome: "Promo da semana", curto: "da semana" },
  achadinho: { nome: "Achadinho", curto: "achadinho" },
};

export function linkValido(url, loja) {
  try {
    const u = new URL(url);
    return /^https?:$/.test(u.protocol) && loja.dominios.test(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function lojasDoProduto(p) {
  return LOJAS.filter((l) => p[l.chave]);
}

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export function dinheiro(v) {
  return v == null ? "" : brl.format(v);
}

export function desconto(p) {
  if (!p.preco || !p.preco_original || p.preco_original <= p.preco) return 0;
  return Math.round((1 - p.preco / p.preco_original) * 100);
}

export function quando(iso) {
  const d = new Date(iso);
  const data = d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const hora = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return `${data} às ${hora}`;
}

export function semAcento(s) {
  return (s ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export function estrelas(nota) {
  if (!nota) return "";
  const cheias = Math.round(nota);
  return "★".repeat(cheias) + "☆".repeat(5 - cheias);
}

export function milhar(n) {
  return new Intl.NumberFormat("pt-BR").format(n);
}

export function expiracaoPara(tipo) {
  if (tipo === "dia") {
    const d = new Date();
    d.setHours(23, 59, 59, 0);
    return d.toISOString();
  }
  if (tipo === "semana") return new Date(Date.now() + 7 * 86400000).toISOString();
  return null;
}
