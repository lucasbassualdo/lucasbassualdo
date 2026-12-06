// Gera as artes de frase (1080x1350) a partir das fotos em fotos/.
// Uso: node render_artes.js
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ARTES = [
  ['p02', 'Eles serão crianças só uma vez.<br>Você será pai a vida toda!<br><br>Não desperdice isso.', 50],
  ['p06', 'Um dia você vai colocar seu filho no chão e nunca mais vai pegá-lo no colo.<br><br>E não vai saber que foi a última vez.', 55],
  ['p07', 'Seu filho não vai lembrar do que você viu no celular.<br>Vai lembrar que você não estava olhando pra ele.', 75],
  ['p08', 'Casa não é o endereço.<br>Casa é onde seus filhos se sentem seguros.<br><br>E esse lugar é você.', 50],
  ['p09', 'Seu filho não vai lembrar de tudo que você disse.<br>Mas nunca vai esquecer como se sentia ao seu lado.', 50],
  ['p10', 'O maior presente que um pai pode dar aos filhos é amar a mãe deles.', 52],
  ['p11', 'Diga "eu te amo" pro seu filho todo dia.<br>Um dia ele vai dizer isso pros filhos dele.', 22],
  ['p12', 'Infância feliz não é a que não teve problemas.<br>É a que teve alguém pra segurar a mão.', 52],
];

const html = (img, text, top) => `<!DOCTYPE html><html><head><style>
  html,body{margin:0;width:1080px;height:1350px;overflow:hidden;background:#000}
  .bg{position:absolute;inset:0;background:url('${img}') center/cover;filter:grayscale(1) contrast(1.05) brightness(.82)}
  .shade{position:absolute;inset:0;background:radial-gradient(ellipse at 50% ${top}%,rgba(0,0,0,.45),rgba(0,0,0,.1) 70%)}
  .t{position:absolute;left:80px;right:80px;top:${top}%;transform:translateY(-50%);text-align:center;
     font-family:'Inter';font-weight:800;font-size:54px;line-height:1.18;color:#fff;letter-spacing:-.5px;text-wrap:balance;
     -webkit-text-stroke:2px #111;paint-order:stroke fill;text-shadow:0 3px 14px rgba(0,0,0,.55)}
  .wm{position:absolute;bottom:38px;width:100%;text-align:center;font-family:'Inter';font-weight:600;font-size:24px;
      color:rgba(255,255,255,.7);letter-spacing:3px}
</style></head><body><div class="bg"></div><div class="shade"></div>
<div class="t">${text.split('<br>').map(s=>s?`<div style="text-wrap:balance">${s}</div>`:'<div style="height:.6em"></div>').join('')}</div><div class="wm">FAMÍLIA BASSUALDO</div></body></html>`;

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1350 } });
  for (const [id, text, top] of ARTES) {
    const img = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(__dirname, 'fotos', id + '.jpg')).toString('base64');
    await p.setContent(html(img, text, top));
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: path.join(__dirname, 'artes', id + '.jpg'), type: 'jpeg', quality: 90 });
    console.log(id);
  }
  await b.close();
})();
