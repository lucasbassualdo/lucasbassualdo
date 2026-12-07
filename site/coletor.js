// "Mandar pra Genally": roda na página do produto que a Gey está vendo (Mercado Livre, Amazon, Shopee
// ou TikTok Shop), lê o que está na tela e abre o painel com o produto, que entra na fila para aprovar.
// Não é robô: só lê a página que ela mesma abriu no navegador dela.
// O painel transforma este arquivo no favorito (bookmarklet), trocando __PAINEL__ pelo endereço do painel.
(() => {
  const PAINEL = "__PAINEL__";
  const h = location.hostname;
  const loja =
    /mercadoli(vre|bre)\.com/.test(h) ? "ml"
    : /amazon\.com/.test(h) ? "amazon"
    : /shopee\.com/.test(h) ? "shopee"
    : /tiktok\.com/.test(h) ? "tiktok"
    : null;
  if (!loja) {
    alert("Abra a página de um produto do Mercado Livre, Amazon, Shopee ou TikTok Shop e toque no botão de novo.");
    return;
  }

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const txt = (s) => ($(s)?.textContent ?? "").replace(/\s+/g, " ").trim();
  const meta = (n) => ($(`meta[property="${n}"]`) ?? $(`meta[name="${n}"]`))?.content?.trim() ?? "";
  const num = (v) => {
    if (v == null) return null;
    if (typeof v === "number") return Number.isFinite(v) && v > 0 ? v : null;
    let t = String(v).replace(/[^\d,.]/g, "");
    if (!t) return null;
    if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
    const n = Number(t);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const inteiro = (v) => {
    const t = String(v ?? "").replace(/[^\d]/g, "");
    return t ? Number(t) : null;
  };

  // 1) Dados estruturados que a própria loja publica (JSON-LD "Product")
  let ld = null;
  for (const s of $$('script[type="application/ld+json"]')) {
    try {
      const j = JSON.parse(s.textContent);
      const todos = [j, ...(Array.isArray(j) ? j : []), ...(j["@graph"] ?? [])].flat();
      ld = todos.find((x) => x && /Product/i.test([].concat(x["@type"] ?? []).join(" "))) ?? ld;
    } catch { /* ignora */ }
  }
  const ofertas = ld ? [].concat(ld.offers ?? [])[0] : null;
  const imagensLd = ld ? [].concat(ld.image ?? []).map((i) => (typeof i === "string" ? i : i?.url)).filter(Boolean) : [];

  const p = {
    loja,
    link: location.href.split("#")[0],
    titulo: ld?.name || meta("og:title") || txt("h1"),
    descricao: (ld?.description || meta("og:description") || meta("description") || "").slice(0, 1500),
    preco: num(ofertas?.price ?? ofertas?.lowPrice ?? meta("product:price:amount") ?? $('[itemprop="price"]')?.getAttribute("content")),
    preco_original: null,
    avaliacao_media: num(ld?.aggregateRating?.ratingValue),
    avaliacao_total: inteiro(ld?.aggregateRating?.reviewCount ?? ld?.aggregateRating?.ratingCount),
    fotos: [...imagensLd],
    trilha: [],
  };

  // 2) Ajustes por loja (o que aparece na tela)
  const dinheiroAndes = (el) => {
    if (!el) return null;
    const f = el.querySelector(".andes-money-amount__fraction")?.textContent ?? "";
    const c = el.querySelector(".andes-money-amount__cents")?.textContent ?? "";
    return num(f + (c ? "," + c : ""));
  };
  if (loja === "ml") {
    p.titulo = txt("h1.ui-pdp-title") || p.titulo;
    p.preco = num($('meta[itemprop="price"]')?.content) ?? dinheiroAndes($(".ui-pdp-price__second-line .andes-money-amount")) ?? p.preco;
    p.preco_original = dinheiroAndes($(".ui-pdp-price__original-value")) ?? dinheiroAndes($("s.andes-money-amount"));
    p.avaliacao_media = num(txt(".ui-pdp-review__rating")) ?? p.avaliacao_media;
    p.avaliacao_total = inteiro(txt(".ui-pdp-review__amount")) ?? p.avaliacao_total;
    const fotosMl = $$(".ui-pdp-gallery__figure img, figure.ui-pdp-gallery__figure img")
      .map((i) => i.getAttribute("data-zoom") || i.getAttribute("data-src") || i.src)
      .filter((u) => u && /^https:/.test(u) && !/data:/.test(u));
    p.fotos = [...fotosMl, ...p.fotos];
    p.trilha = $$(".andes-breadcrumb__item a, .andes-breadcrumb__link").map((a) => a.textContent.trim());
  }
  if (loja === "amazon") {
    p.titulo = txt("#productTitle") || p.titulo;
    p.preco = num(txt("#corePrice_feature_div .a-price .a-offscreen") || txt("#corePriceDisplay_desktop_feature_div .a-price .a-offscreen") || txt(".a-price.priceToPay .a-offscreen") || txt("#corePrice_mobile_feature_div .a-price .a-offscreen") || txt("#apex_offerDisplay_mobile .a-price .a-offscreen")) ?? p.preco;
    p.preco_original = num(txt("#corePriceDisplay_desktop_feature_div .basisPrice .a-offscreen") || txt(".basisPrice .a-offscreen") || txt("#corePrice_feature_div .a-price.a-text-price .a-offscreen") || txt("#corePrice_mobile_feature_div .a-price.a-text-price .a-offscreen"));
    p.avaliacao_media = num(($("#acrPopover")?.getAttribute("title") ?? "").split(" ")[0]) ?? p.avaliacao_media;
    p.avaliacao_total = inteiro(txt("#acrCustomerReviewText")) ?? p.avaliacao_total;
    const principal = $("#landingImage") ?? $("#main-image") ?? $("img[data-a-hires]");
    let grandes = [];
    try { grandes = Object.keys(JSON.parse(principal?.getAttribute("data-a-dynamic-image") || "{}")); } catch { /* ignora */ }
    const hires = principal?.getAttribute("data-old-hires") || principal?.getAttribute("data-a-hires");
    const miniaturas = $$("#altImages img").map((i) => i.src).filter((u) => /\/images\/I\//.test(u)).map((u) => u.replace(/\._[^/]*_\./, "._AC_SL1000_."));
    p.fotos = [...(hires ? [hires] : []), ...grandes.slice(-1), ...miniaturas, ...p.fotos];
    p.descricao = $$("#feature-bullets li span").map((s) => s.textContent.trim()).filter(Boolean).slice(0, 4).join(" ").slice(0, 1500) || p.descricao;
    p.trilha = $$("#wayfinding-breadcrumbs_feature_div a").map((a) => a.textContent.trim());
  }
  if (loja === "shopee" || loja === "tiktok") {
    p.titulo = p.titulo || txt("h1");
    if (!p.fotos.length && meta("og:image")) p.fotos.push(meta("og:image"));
  }
  if (!p.fotos.length && meta("og:image")) p.fotos.push(meta("og:image"));

  // limpa
  p.titulo = (p.titulo || "").replace(/\s*[|-]\s*(Mercado Livre|Amazon\.com\.br.*|Shopee Brasil|TikTok.*)$/i, "").slice(0, 160);
  p.fotos = [...new Set(p.fotos.filter((u) => typeof u === "string" && /^https:\/\//.test(u)))].slice(0, 8);
  if (p.preco_original && p.preco && p.preco_original <= p.preco) p.preco_original = null;
  p.trilha = p.trilha.filter(Boolean).slice(0, 6);

  if (!p.titulo) {
    alert("Não achei o produto nesta página. Abra a página do produto (não a busca) e toque de novo.");
    return;
  }
  const bytes = new TextEncoder().encode(JSON.stringify(p));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  const pacote = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  // Abre o painel numa janelinha que salva na fila e se fecha sozinha: a Gey continua na loja.
  const celular = matchMedia("(pointer: coarse)").matches;
  const janela = window.open(`${PAINEL}?rapido=1#coletar=${pacote}`, "_blank", celular ? "" : "popup,width=420,height=520,left=60,top=60");
  if (!janela) location.href = `${PAINEL}#coletar=${pacote}`;
})();
