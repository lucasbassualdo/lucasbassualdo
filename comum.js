// Utilidades compartilhadas entre vitrine e painel.

export const LOJAS = [
  { chave: "link_ml", id: "ml", nome: "Mercado Livre", botao: "Comprar no Mercado Livre", dominios: /(^|\.)(mercadoli(vre|bre)\.com(\.br)?|meli\.la)$/ },
  { chave: "link_amazon", id: "amazon", nome: "Amazon", botao: "Comprar na Amazon", dominios: /(^|\.)(amazon\.com(\.br)?|amzn\.to|a\.co)$/ },
  { chave: "link_shopee", id: "shopee", nome: "Shopee", botao: "Comprar na Shopee", dominios: /(^|\.)(shopee\.com\.br|shp\.ee)$/ },
  { chave: "link_tiktok", id: "tiktok", nome: "TikTok Shop", botao: "Comprar no TikTok", dominios: /(^|\.)tiktok\.com$/ },
];

// Qualquer link de loja (LOJAS) começa um anúncio no chat; a loja do link vira o botão de compra.
// A API do Mercado Livre exige um app (que hoje não conseguimos criar). Sem ele, o link não é lido
// automaticamente: o caminho principal é link + print do anúncio (ou foto + nome + preço).
// Se um dia o app existir (secrets ML_CLIENT_ID/ML_CLIENT_SECRET), mude para true.
export const LEITURA_AUTOMATICA_ML = true; // o assistente (Claude) abre o link do anúncio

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

// Categorias de fábrica. A lista que vale é a da tabela "categorias" (a Gey edita no painel);
// esta só é usada enquanto a tabela não existe ou no modo demonstração.
export const CATEGORIAS_PADRAO = [
  ["Cozinha", "img/cat-casa.webp"],
  ["Eletrodomésticos", "img/cat-eletrodomesticos.webp"],
  ["Banho", "img/cat-banho.webp"],
  ["Skin Care", "img/cat-beleza.webp"],
  ["Bem-estar", "img/cat-fitness.webp"],
  ["Make Up", "img/cat-make-up.webp"],
  ["Perfumaria", "img/cat-perfumaria.webp"],
  ["Acessórios", "img/cat-moda.webp"],
  ["Moda infantil", "img/cat-bebes.webp"],
  ["Moda praia", "img/cat-moda-praia.webp"],
  ["Lingerie", "img/cat-lingerie.webp"],
  ["Moda masculina", "img/cat-moda-masculina.webp"],
  ["Calçados", "img/cat-calcados.webp"],
  ["Decoração", "img/cat-decoracao.webp"],
  ["Volta às aulas", "img/cat-volta-as-aulas.webp"],
].map(([nome, imagem], i) => ({ id: `padrao-${i + 1}`, nome, imagem, ordem: (i + 1) * 10, ativa: true }));

// Departamentos do menu: agrupam as categorias como o visitante procura.
// Categoria nova entra sozinha no departamento certo pelas "pistas" do nome; se nenhuma bater, vai para "Mais".
// A ordem dentro de cada departamento segue a ordem das categorias no painel.
export const GRUPOS = [
  { id: "beleza", nome: "Beleza & Bem-estar", curto: "Beleza", cats: ["Skin Care", "Make Up", "Perfumaria", "Banho", "Bem-estar"],
    pistas: /beleza|skin|make|maqui|perfum|cabelo|unha|banho|bem.?estar|saude|fitness|cosmet|autocuidado/ },
  { id: "casa", nome: "Casa", curto: "Casa", cats: ["Cozinha", "Eletrodomésticos", "Decoração"],
    pistas: /casa|cozinha|eletro|decora|mesa|cama|organiza|limpeza|jardim|pet|utilidade/ },
  { id: "moda", nome: "Moda", curto: "Moda", cats: ["Acessórios", "Calçados", "Lingerie", "Moda praia", "Moda masculina"],
    pistas: /moda|roupa|calcad|sapat|tenis|bolsa|acessor|lingerie|praia|biquini|joia|bijou|relogio|oculos|fitness wear/ },
  { id: "infantil", nome: "Infantil & Escola", curto: "Infantil", cats: ["Moda infantil", "Volta às aulas"],
    pistas: /infantil|bebe|crianca|kids|escola|aula|papelaria|brinquedo|maternidade/ },
];
export const GRUPO_MAIS = { id: "mais", nome: "Mais", curto: "Mais", cats: [] };

// Ordem de verificação das pistas: Infantil antes de Moda ("Moda infantil"), Beleza antes de Casa ("Banho")
const ORDEM_PISTAS = ["infantil", "beleza", "casa", "moda"];
export function grupoDaCategoria(nome) {
  const n = semAcento(nome);
  if (!n) return GRUPO_MAIS;
  const exato = GRUPOS.find((g) => g.cats.some((c) => semAcento(c) === n));
  if (exato) return exato;
  for (const id of ORDEM_PISTAS) { const g = GRUPOS.find((x) => x.id === id); if (g.pistas.test(n)) return g; }
  return GRUPO_MAIS;
}
// Imagem de fábrica para categoria sem foto: primeiro pelo nome exato, depois por palavra-chave.
const IMAGENS_PISTA = [
  [/make|maqui|batom|base|sombra|paleta/, "img/cat-make-up.webp"],
  [/perfum|fragran|colonia/, "img/cat-perfumaria.webp"],
  [/skin|pele|facial|solar|protetor|serum|hidrat|cosmet|beleza|autocuidado|cabelo|unha/, "img/cat-beleza.webp"],
  [/banho|toalha|sabonete/, "img/cat-banho.webp"],
  [/saude|farmac|vitamin|suplement/, "img/cat-saude.webp"],
  [/bem.?estar|fitness|academia|treino|esporte|yoga/, "img/cat-fitness.webp"],
  [/bebe|infantil|crianca|kids|maternidade|brinquedo/, "img/cat-bebes.webp"],
  [/escola|aula|papelaria|caderno|mochila/, "img/cat-volta-as-aulas.webp"],
  [/praia|biquini|mai[oô]/, "img/cat-moda-praia.webp"],
  [/lingerie|intima|pijama/, "img/cat-lingerie.webp"],
  [/masculin|homem/, "img/cat-moda-masculina.webp"],
  [/calcad|sapat|tenis|sandalia|bota|chinelo/, "img/cat-calcados.webp"],
  [/acessor|bolsa|joia|bijou|relogio|oculos|moda|roupa|vestido|feminin/, "img/cat-moda.webp"],
  [/eletro|airfryer|air fryer|liquidific|aspirador/, "img/cat-eletrodomesticos.webp"],
  [/mesa|jantar|louca|copo|taca/, "img/cat-mesa.webp"],
  [/decora|quadro|vaso|luminaria|ilumina|tapete|cortina/, "img/cat-decoracao.webp"],
  [/cozinha|panela|utilidade|casa|organiza|limpeza|cama|jardim|pet/, "img/cat-casa.webp"],
];
export function imagemPadraoCategoria(nome) {
  const n = semAcento(nome);
  if (!n) return "";
  const exata = CATEGORIAS_PADRAO.find((c) => semAcento(c.nome) === n);
  if (exata) return exata.imagem;
  return IMAGENS_PISTA.find(([re]) => re.test(n))?.[1] ?? "";
}

export const grupoPorId = (id) => (id === "mais" ? GRUPO_MAIS : GRUPOS.find((g) => g.id === id) ?? null);

// Comunidade (grupo de WhatsApp da Gey). Trocou o link? Gere o QR de novo (SITE.md explica).
export const COMUNIDADE = {
  nome: "Achadinhos: Boas Escolhas, Sempre!",
  link: "https://chat.whatsapp.com/EjerOymG1IsDSqM934LGRx",
  qr: "img/comunidade-qr.svg",
};

// Especial sazonal. Produtos com a tag abaixo entram no destaque da home.
// Para a próxima campanha, troque nome, tag, textos e a data final.
export const CAMPANHA = {
  tag: "natal",
  nome: "Natal & Ano Novo",
  curto: "Natal",
  chamada: "Presentes e achados para as festas",
  texto: "Uma curadoria para presentear, decorar e receber bem na virada.",
  imagem: "img/hero-natal.webp",
  ate: "2027-01-06T23:59:59-03:00",
};

export function campanhaAtiva(agora = new Date()) {
  return !!CAMPANHA.tag && agora < new Date(CAMPANHA.ate);
}

export function naCampanha(p) {
  return (p.tags ?? []).some((t) => semAcento(t) === CAMPANHA.tag);
}
