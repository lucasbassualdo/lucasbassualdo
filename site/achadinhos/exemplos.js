// Dados FICTÍCIOS só para o modo demonstração. Somem quando o Supabase é conectado.
function foto(emoji, cor) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="${cor}"/><text x="200" y="230" font-size="150" text-anchor="middle">${emoji}</text><text x="200" y="350" font-size="26" text-anchor="middle" fill="#3A1F22" font-family="sans-serif" opacity=".6">EXEMPLO</text></svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

const agora = Date.now();
const dia = 86400000;
const fimDoDia = new Date(); fimDoDia.setHours(23, 59, 59, 0);

export const EXEMPLOS = [
  { titulo: "Air fryer 4L digital (exemplo)", categoria: "Casa e Cozinha", tags: ["cozinha", "eletroportáteis", "air fryer"], tipo: "dia", preco: 299.9, preco_original: 459.9, avaliacao_media: 4.8, avaliacao_total: 12873, emoji: "🍟", cor: "#F6EEDC", lojas: ["amazon", "shopee"] },
  { titulo: "Kit 6 potes herméticos de vidro (exemplo)", categoria: "Casa e Cozinha", tags: ["organização", "cozinha", "potes"], tipo: "achadinho", preco: 89.9, preco_original: 129.9, avaliacao_media: 4.7, avaliacao_total: 3410, emoji: "🫙", cor: "#EFE4CC", lojas: ["shopee", "tiktok"] },
  { titulo: "Sérum facial vitamina C (exemplo)", categoria: "Beleza e Cuidado Pessoal", tags: ["skincare", "rosto", "vitamina c"], tipo: "semana", preco: 49.9, preco_original: 79.9, avaliacao_media: 4.6, avaliacao_total: 980, emoji: "🧴", cor: "#F3DCD6", lojas: ["amazon", "tiktok"] },
  { titulo: "Escova secadora 3 em 1 (exemplo)", categoria: "Beleza e Cuidado Pessoal", tags: ["cabelo", "escova secadora"], tipo: "dia", preco: 159.9, preco_original: 249.9, avaliacao_media: 4.5, avaliacao_total: 5402, emoji: "💇‍♀️", cor: "#F6EEDC", lojas: ["amazon"] },
  { titulo: "Mochila maternidade impermeável (exemplo)", categoria: "Bebês", tags: ["maternidade", "bolsa", "passeio"], tipo: "achadinho", preco: 119.9, preco_original: null, avaliacao_media: 4.9, avaliacao_total: 2210, emoji: "🎒", cor: "#E6D3BC", lojas: [] },
  { titulo: "Fone bluetooth com cancelamento de ruído (exemplo)", categoria: "Eletrônicos, Áudio e Vídeo", tags: ["fone", "bluetooth", "áudio"], tipo: "semana", preco: 199.0, preco_original: 349.0, avaliacao_media: 4.4, avaliacao_total: 7650, emoji: "🎧", cor: "#E9E2D6", lojas: ["amazon", "shopee", "tiktok"] },
  { titulo: "Organizador de maquiagem giratório (exemplo)", categoria: "Casa e Cozinha", tags: ["organização", "maquiagem", "banheiro"], tipo: "achadinho", preco: 45.9, preco_original: 69.9, avaliacao_media: 4.6, avaliacao_total: 1534, emoji: "💄", cor: "#F3DCD6", lojas: ["shopee"] },
  { titulo: "Garrafa térmica 1L inox (exemplo)", categoria: "Esportes e Fitness", tags: ["garrafa", "térmica", "academia"], tipo: "dia", preco: 59.9, preco_original: 99.9, avaliacao_media: 4.8, avaliacao_total: 8890, emoji: "🥤", cor: "#EFE4CC", lojas: ["amazon", "tiktok"] },
].map((e, i) => ({
  id: `exemplo-${i + 1}`,
  created_at: new Date(agora - i * 3600000).toISOString(),
  link_ml: "https://www.mercadolivre.com.br/",
  ml_item_id: null,
  titulo: e.titulo,
  descricao: "Produto fictício do modo demonstração. Quando o Supabase estiver conectado, a descrição vem direto do anúncio no Mercado Livre.",
  preco: e.preco,
  preco_original: e.preco_original,
  fotos: [foto(e.emoji, e.cor)],
  avaliacao_media: e.avaliacao_media,
  avaliacao_total: e.avaliacao_total,
  categoria: e.categoria,
  tags: e.tags,
  tipo: e.tipo,
  expira_em: e.tipo === "dia" ? fimDoDia.toISOString() : e.tipo === "semana" ? new Date(agora + 7 * dia).toISOString() : null,
  link_amazon: e.lojas.includes("amazon") ? "https://www.amazon.com.br/" : null,
  link_shopee: e.lojas.includes("shopee") ? "https://shopee.com.br/" : null,
  link_tiktok: e.lojas.includes("tiktok") ? "https://www.tiktok.com/" : null,
  ativo: true,
  disponivel: true,
  preco_atualizado_em: new Date(agora - (i + 1) * 1800000).toISOString(),
}));

export function produtoDeExemploImportado(url) {
  return {
    ml_item_id: null,
    titulo: "Produto importado no modo demonstração",
    descricao: `No modo demonstração não há conexão com o Mercado Livre. Depois de conectar o Supabase, o título, as fotos, o preço, a descrição e as avaliações deste link vêm automaticamente:\n${url}`,
    preco: 99.9,
    preco_original: 149.9,
    fotos: [foto("🛍️", "#F6EEDC")],
    avaliacao_media: 4.7,
    avaliacao_total: 1200,
    categoria: "Casa e Cozinha",
    tags: ["exemplo"],
    disponivel: true,
  };
}
