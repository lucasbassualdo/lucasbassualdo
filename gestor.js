// Gestão de anúncios publicados pelo chat: entende pedidos como
// "muda o preço do vestido para 79,90", "pausa a air fryer", "exclui o fone", "lista as promos do dia".
// A IA (função assistente, modo "gerenciar") interpreta; este arquivo tem um intérprete simples
// para quando a IA não está disponível (e para o modo demonstração), e o que é comum aos dois.
import { semAcento, TIPOS, dinheiro } from "./comum.js?v=66cbc5a9bc";

export const ACOES = ["editar", "pausar", "reativar", "excluir", "renovar", "listar", "abrir_formulario", "novo_anuncio", "nenhuma"];

const VAZIO = {
  titulo: null, descricao: null, preco: null, preco_original: null, categoria: null, criar_categoria: null,
  tipo: null, natal: null, tags_adicionar: [], tags_remover: [],
  link_ml: null, link_amazon: null, link_shopee: null, link_tiktok: null, remover_links: [], fotos: null,
};
export const alteracoesVazias = () => structuredClone(VAZIO);

// Palavras que indicam que ela está falando de anúncios que já existem.
const GESTAO = /\b(exclu\w*|apag\w*|delet\w*|remov\w*|pausa\w*|despaus\w*|reativ\w*|ativa\w*|renov\w*|edit\w*|alter\w*|mud\w*|troc\w*|corrig\w*|ajust\w*|list\w*|mostr\w*|quais|tira\w*|volta\w*|esconde\w*|baix\w*|aument\w*|sobe|coloca\w*)\b/;

export function pareceGestao(texto) {
  return GESTAO.test(semAcento(texto));
}

const PARADAS = new Set("para pra pro com sem que dos das nos nas uma uns umas por favor esse essa este esta isso aquele aquela anuncio anuncios produto produtos preco valor vitrine agora reais todos todas".split(" "));

function palavras(t) {
  return semAcento(t).replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length >= 3 && !PARADAS.has(w));
}

// Produtos citados no texto, do mais provável ao menos provável.
export function acharProdutos(texto, produtos) {
  const ws = palavras(texto);
  if (!ws.length) return [];
  const pontos = produtos.map((p) => {
    const t = semAcento(`${p.titulo} ${p.categoria ?? ""} ${(p.tags ?? []).join(" ")}`);
    const n = ws.filter((w) => t.includes(w)).length;
    return { p, n };
  }).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  if (!pontos.length) return [];
  const melhor = pontos[0].n;
  return pontos.filter((x) => x.n === melhor).map((x) => x.p);
}

function numeroBR(t) {
  const m = t.match(/(\d{1,3}(?:\.\d{3})*,\d{2}|\d+(?:[.,]\d{1,2})?)/);
  if (!m) return null;
  const s = m[1].includes(",") ? m[1].replace(/\./g, "").replace(",", ".") : m[1];
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

// Intérprete simples (sem IA). Cobre os pedidos mais comuns.
export function interpretarLocal(texto, produtos) {
  const t = semAcento(texto);
  const r = { acao: "nenhuma", produto_ids: [], alteracoes: alteracoesVazias(), mensagem: "", pergunta: null };
  const citados = acharProdutos(texto, produtos);
  r.produto_ids = citados.map((p) => p.id);

  if (/\b(list\w*|mostr\w*|quais)\b/.test(t)) {
    r.acao = "listar";
    const tipo = /\bdia\b/.test(t) ? "dia" : /\bsemana\b/.test(t) ? "semana" : /achadinh/.test(t) ? "achadinho" : null;
    const lista = tipo ? produtos.filter((p) => p.tipo === tipo) : /pausad/.test(t) ? produtos.filter((p) => !p.ativo) : produtos;
    r.produto_ids = lista.map((p) => p.id);
    return r;
  }
  if (/\b(exclu\w*|apag\w*|delet\w*|remov\w*)\b/.test(t)) r.acao = "excluir";
  else if (/\b(despaus\w*|reativ\w*|volta\w*|ativa\w*)\b/.test(t)) r.acao = "reativar";
  else if (/\b(pausa\w*|tira\w*|esconde\w*)\b/.test(t)) r.acao = "pausar";
  else if (/\brenov\w*\b/.test(t)) r.acao = "renovar";
  else if (/\b(preco|valor|custa|r\$)\b/.test(t) || /r\$/.test(t)) {
    const n = numeroBR(texto.replace(/^[^\d]*?(para|pra|por|r\$)\s*/i, ""));
    if (n) {
      r.acao = "editar";
      if (/\b(antes|original|de)\b.*\b(era|antes)\b|preco antes|preco original/.test(t)) r.alteracoes.preco_original = n;
      else r.alteracoes.preco = n;
    }
  } else if (/\bnatal\b/.test(t)) {
    r.acao = "editar";
    r.alteracoes.natal = !/\b(tira|remove|sai)\w*\b/.test(t);
  } else if (/\b(promo do dia|do dia)\b/.test(t)) {
    r.acao = "editar"; r.alteracoes.tipo = "dia";
  } else if (/\b(promo da semana|da semana)\b/.test(t)) {
    r.acao = "editar"; r.alteracoes.tipo = "semana";
  } else if (/\b(edit\w*|abr\w*|alter\w*|mud\w*|troc\w*|ajust\w*)\b/.test(t)) {
    r.acao = "abrir_formulario";
  }
  if (r.acao !== "nenhuma" && r.acao !== "listar" && !r.produto_ids.length) {
    r.pergunta = "De qual anúncio você está falando? Escreve uma parte do nome.";
  }
  return r;
}

// Texto curto do que vai mudar num produto, para a confirmação.
export function descreverMudancas(p, alt, extra = {}) {
  const linhas = [];
  const de = (a, b) => `${a} → <strong>${b}</strong>`;
  if (alt.titulo && alt.titulo !== p.titulo) linhas.push(`título: ${de(p.titulo, alt.titulo)}`);
  if (alt.preco != null && alt.preco !== p.preco) linhas.push(`preço: ${de(dinheiro(p.preco), dinheiro(alt.preco))}`);
  if (alt.preco_original != null && alt.preco_original !== p.preco_original) linhas.push(`preço antes: ${de(dinheiro(p.preco_original) || "—", dinheiro(alt.preco_original))}`);
  if (alt.descricao && alt.descricao !== p.descricao) linhas.push("descrição nova");
  const cat = alt.criar_categoria || alt.categoria;
  if (cat && cat !== p.categoria) linhas.push(`categoria: ${de(p.categoria ?? "—", cat)}${alt.criar_categoria ? " (nova)" : ""}`);
  if (alt.tipo && alt.tipo !== p.tipo) linhas.push(`tipo: ${de(TIPOS[p.tipo]?.nome, TIPOS[alt.tipo]?.nome)}`);
  if (alt.natal != null) linhas.push(alt.natal ? "entra no especial de Natal" : "sai do especial de Natal");
  if (alt.tags_adicionar?.length) linhas.push(`tags novas: ${alt.tags_adicionar.join(", ")}`);
  if (alt.tags_remover?.length) linhas.push(`tira tags: ${alt.tags_remover.join(", ")}`);
  const LJ = { ml: ["link_ml", "Mercado Livre", "no"], amazon: ["link_amazon", "Amazon", "na"], shopee: ["link_shopee", "Shopee", "na"], tiktok: ["link_tiktok", "TikTok Shop", "no"] };
  for (const [k, nome, art] of Object.values(LJ)) {
    if (alt[k]) linhas.push(`botão “Comprar ${art} ${nome}”: ${p[k] ? "link trocado" : "novo"}`);
  }
  for (const l of alt.remover_links ?? []) if (LJ[l]) linhas.push(`tira o botão ${LJ[l][2]} ${LJ[l][1]}`);
  if (alt.fotos === "adicionar" && extra.fotos) linhas.push(`${extra.fotos} foto(s) nova(s)`);
  if (alt.fotos === "substituir" && extra.fotos) linhas.push(`troca as fotos por ${extra.fotos} nova(s)`);
  if (alt.fotos === "capa" && extra.fotos) linhas.push("foto nova vira a capa");
  return linhas;
}
