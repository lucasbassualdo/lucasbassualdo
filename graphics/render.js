// Renderiza os gráficos do EDL em PNG (com transparência) a partir de templates HTML.
// Uso: node graphics/render.js <specs.json>
// specs.json: [{ "out": "/abs/path.png", "template": "chapter_card", "W": 1920, "H": 1080, "data": {...} }]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const FONTS = path.join(__dirname, 'node_modules', '@fontsource');
const font = (fam, file) => `@font-face{font-family:'${fam}';src:url('file://${FONTS}/${file}') format('woff2');font-weight:${file.match(/-(\d{3})-/)[1]};}`;
const FONT_CSS = [
  font('Fraunces', 'fraunces/files/fraunces-latin-600-normal.woff2'),
  font('Fraunces', 'fraunces/files/fraunces-latin-800-normal.woff2'),
  font('Fraunces', 'fraunces/files/fraunces-latin-900-normal.woff2'),
  font('Caveat', 'caveat/files/caveat-latin-700-normal.woff2'),
  font('Montserrat', 'montserrat/files/montserrat-latin-800-normal.woff2'),
  font('Montserrat', 'montserrat/files/montserrat-latin-900-normal.woff2'),
].join('\n');

// Paleta "mudança": bordô, creme e caramelo (preset notas_cozy) + branco para textos sobre vídeo
const C = { primary: '#7A2E35', cream: '#F6EEDC', caramel: '#C9A27A', ink: '#3A1F22' };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

const T = {
  // Legenda do gancho: branca, sem caixa, centralizada embaixo. data.text já vem com as palavras reveladas.
  hook_caption: (d, W, H) => `
    <div style="position:absolute;left:0;right:0;bottom:${H * (d.bottom ?? 0.12)}px;text-align:center;padding:0 ${W * 0.08}px">
      <span style="font:800 ${Math.min(H, W) * 0.062}px Montserrat;color:#fff;line-height:1.15;
        text-shadow:0 3px 14px rgba(0,0,0,.75),0 0 3px rgba(0,0,0,.9)">${esc(d.text)}${d.highlight ? ` <span style="color:${C.caramel}">${esc(d.highlight)}</span>` : ''}</span>
    </div>`,

  // Etiqueta de lugar: pílula creme com pino, canto inferior
  location_tag: (d, W, H) => `
    <div style="position:absolute;${d.side === 'right' ? 'right' : 'left'}:${W * 0.05}px;bottom:${H * 0.09}px;
      display:flex;align-items:center;gap:${H * 0.014}px;background:${C.cream};border-radius:${H}px;
      padding:${H * 0.014}px ${H * 0.03}px ${H * 0.014}px ${H * 0.02}px;box-shadow:0 10px 30px rgba(0,0,0,.35)">
      <svg width="${H * 0.04}" height="${H * 0.04}" viewBox="0 0 24 24"><path fill="${C.primary}" d="M12 2C8 2 5 5.1 5 9c0 5.2 7 13 7 13s7-7.8 7-13c0-3.9-3-7-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>
      <div>
        <div style="font:800 ${H * 0.036}px Fraunces;color:${C.primary};line-height:1">${esc(d.title)}</div>
        ${d.subtitle ? `<div style="font:700 ${H * 0.026}px Caveat;color:${C.ink};margin-top:2px">${esc(d.subtitle)}</div>` : ''}
      </div>
    </div>`,

  // Capítulo em tela cheia: fundo bordô, número/título creme + ✦
  chapter_card: (d, W, H) => `
    <div style="position:absolute;inset:0;background:${C.primary};display:flex;flex-direction:column;
      align-items:center;justify-content:center;color:${C.cream}">
      <div style="font:900 ${H * 0.2}px Fraunces;line-height:1">${esc(d.number)}</div>
      <div style="font:600 ${H * 0.05}px Fraunces;margin-top:${H * 0.02}px;letter-spacing:.5px">✦ ${esc(d.title)}</div>
      ${d.subtitle ? `<div style="font:700 ${H * 0.04}px Caveat;color:${C.caramel};margin-top:${H * 0.015}px">${esc(d.subtitle)}</div>` : ''}
    </div>`,

  // Rota: cartão creme no terço superior com origem → destino
  route_card: (d, W, H) => `
    <div style="position:absolute;${d.side === 'right' ? 'right' : 'left'}:${W * 0.05}px;top:${H * 0.08}px;
      background:${C.cream};border-radius:${H * 0.022}px;padding:${H * 0.03}px ${H * 0.04}px;
      box-shadow:0 14px 40px rgba(0,0,0,.35);transform:rotate(-2deg)">
      <div style="position:absolute;top:-${H * 0.018}px;left:50%;width:${H * 0.14}px;height:${H * 0.036}px;
        margin-left:-${H * 0.07}px;background:rgba(201,162,122,.75);transform:rotate(3deg)"></div>
      <div style="display:flex;align-items:center;gap:${H * 0.025}px;font:800 ${H * 0.048}px Fraunces;color:${C.primary}">
        <span>${esc(d.from)}</span>
        <svg width="${H * 0.09}" height="${H * 0.04}" viewBox="0 0 90 40"><path d="M2 20 H78" stroke="${C.caramel}" stroke-width="5" stroke-dasharray="8 7" stroke-linecap="round"/><path d="M70 8 L86 20 L70 32" fill="none" stroke="${C.primary}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <span>${esc(d.to)}</span>
      </div>
      ${d.note ? `<div style="font:700 ${H * 0.034}px Caveat;color:${C.ink};margin-top:${H * 0.008}px">${esc(d.note)}</div>` : ''}
    </div>`,

  // Frase de impacto: texto grande branco no lado livre
  kinetic_text: (d, W, H) => `
    <div style="position:absolute;${d.side === 'right' ? 'right' : 'left'}:${W * 0.06}px;top:${d.top ?? H * 0.12}px;
      width:${W * (d.width ?? 0.4)}px;text-align:${d.side === 'right' ? 'right' : 'left'}">
      <div style="font:900 ${H * (d.size ?? 0.075)}px Montserrat;color:#fff;line-height:1.05;
        text-shadow:0 4px 18px rgba(0,0,0,.6)">${esc(d.text)}</div>
      ${d.small ? `<div style="font:700 ${H * 0.045}px Caveat;color:${C.cream};margin-top:${H * 0.01}px;text-shadow:0 2px 10px rgba(0,0,0,.7)">${esc(d.small)}</div>` : ''}
    </div>`,

  // Tela final
  end_card: (d, W, H) => `
    <div style="position:absolute;inset:0;background:${C.primary};display:flex;flex-direction:column;
      align-items:center;justify-content:center;color:${C.cream};text-align:center">
      <div style="font:900 ${H * 0.085}px Fraunces;line-height:1.1;max-width:${W * 0.8}px">${esc(d.title)}</div>
      <div style="font:700 ${H * 0.05}px Caveat;color:${C.caramel};margin-top:${H * 0.03}px">${esc(d.subtitle || '')}</div>
    </div>`,

  // Thumbnail: foto de fundo + texto grande + selo
  thumbnail: (d, W, H) => `
    <div style="position:absolute;inset:0;background:url('file://${d.photo}') center/cover"></div>
    <div style="position:absolute;inset:0;background:linear-gradient(${d.side === 'right' ? '270deg' : '90deg'},rgba(20,8,10,.82) 0%,rgba(20,8,10,.55) 38%,rgba(20,8,10,0) 62%)"></div>
    <div style="position:absolute;${d.side === 'right' ? 'right' : 'left'}:${W * 0.045}px;top:${H * 0.1}px;width:${W * 0.46}px;
      text-align:${d.side === 'right' ? 'right' : 'left'}">
      <div style="display:inline-block;background:${C.caramel};color:${C.ink};font:900 ${H * 0.06}px Montserrat;
        padding:${H * 0.012}px ${H * 0.03}px;border-radius:${H * 0.015}px;transform:rotate(-3deg)">${esc(d.badge)}</div>
      <div style="font:900 ${H * 0.165}px Montserrat;color:#fff;line-height:.95;margin-top:${H * 0.04}px;
        text-shadow:0 6px 24px rgba(0,0,0,.7)">${d.title}</div>
      ${d.route ? `<div style="font:800 ${H * 0.06}px Fraunces;color:${C.cream};margin-top:${H * 0.035}px;text-shadow:0 3px 14px rgba(0,0,0,.8)">${esc(d.route)}</div>` : ''}
    </div>`,

  // Frase única centralizada (TikTok): dentro da zona segura, longe dos ícones da direita e da legenda de baixo
  center_phrase: (d, W, H) => `
    <div style="position:absolute;left:${W * 0.1}px;right:${W * 0.1}px;top:${H * (d.top ?? 0.4)}px;transform:translateY(-50%);text-align:center">
      <div style="font:900 ${W * (d.size ?? 0.085)}px Montserrat;color:#fff;line-height:1.1;
        text-shadow:0 4px 22px rgba(0,0,0,.75),0 0 4px rgba(0,0,0,.6)">${d.text}</div>
    </div>`,

  // Texto de Reel no estilo dos que performaram: branco, 2–3 linhas curtas, centralizado, sombra suave
  reel_text: (d, W, H) => `
    <div style="position:absolute;left:${W * 0.05}px;right:${W * 0.05}px;top:${H * (d.top ?? 0.66)}px;transform:translateY(-50%);text-align:center">
      <div style="font:700 ${W * 0.044}px Inter, sans-serif;white-space:nowrap;color:#fff;line-height:1.25;
        text-shadow:0 2px 10px rgba(0,0,0,.75),0 0 2px rgba(0,0,0,.8)">${d.text}</div>
    </div>`,

  // Capa vertical (Shorts/Reels): texto no topo, rota embaixo, rostos no meio (zona segura do app)
  thumbnail_vertical: (d, W, H) => `
    <div style="position:absolute;inset:0;background:url('file://${d.photo}') center/cover"></div>
    <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(20,8,10,.85) 0%,rgba(20,8,10,.35) 26%,rgba(20,8,10,0) 40%,rgba(20,8,10,0) 75%,rgba(20,8,10,.8) 100%)"></div>
    <div style="position:absolute;left:0;right:0;top:${H * 0.085}px;text-align:center">
      <div style="display:inline-block;background:${C.caramel};color:${C.ink};font:900 ${W * 0.075}px Montserrat;
        padding:${W * 0.012}px ${W * 0.04}px;border-radius:${W * 0.02}px;transform:rotate(-3deg)">${esc(d.badge)}</div>
      <div style="font:900 ${W * 0.148}px Montserrat;color:#fff;line-height:.92;margin-top:${W * 0.04}px;
        text-shadow:0 6px 28px rgba(0,0,0,.8)">${d.title}</div>
    </div>
    ${d.route ? `<div style="position:absolute;left:0;right:0;bottom:${H * 0.17}px;text-align:center;font:800 ${W * 0.075}px Fraunces;color:${C.cream};text-shadow:0 3px 16px rgba(0,0,0,.9)">${esc(d.route)}</div>` : ''}`,
};

(async () => {
  const specs = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const s of specs) {
    const W = s.W || 1920, H = s.H || 1080;
    await page.setViewportSize({ width: W, height: H });
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${FONT_CSS}
      html,body{margin:0;width:${W}px;height:${H}px;background:transparent;overflow:hidden}</style></head>
      <body><div style="position:relative;width:${W}px;height:${H}px">${T[s.template](s.data, W, H)}</div></body></html>`;
    const tmpHtml = path.join(require('os').tmpdir(), `gfx_${process.pid}.html`);
    fs.writeFileSync(tmpHtml, html);
    await page.goto('file://' + tmpHtml, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    fs.mkdirSync(path.dirname(s.out), { recursive: true });
    await page.screenshot({ path: s.out, omitBackground: !s.template.startsWith('thumbnail'), type: 'png' });
    console.log('ok', path.basename(s.out));
  }
  await browser.close();
})();
