// Monta as artes finais dos virais (upscale + assinatura) e o criativo v4 (foto + título + caixa).
// Uso: node render_virais.js
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const D = __dirname;
const b64 = f => 'data:image/' + (f.endsWith('.png') ? 'png' : 'jpeg') + ';base64,' + fs.readFileSync(path.join(D, f)).toString('base64');
const size = f => execSync(`python3 -c "from PIL import Image;print(*Image.open('${path.join(D, f)}').size)"`).toString().trim().split(' ').map(Number);

const WM = `.wm{position:absolute;bottom:34px;width:100%;text-align:center;font-family:'Inter';font-weight:600;font-size:24px;
  color:rgba(255,255,255,.78);letter-spacing:3px;text-shadow:0 2px 8px rgba(0,0,0,.6)}`;

// [saida, imagem, altura do quadro, posição vertical do recorte]
const VIRAIS = [
  ['v1', 'up/v1.png', null, 'center'],
  ['v2', 'up/v2.png', 1350, 'center'],
  ['v3', 'up/v3.png', 1350, 'bottom'],
];

const viral = (img, h, pos) => `<!DOCTYPE html><html><head><style>
  html,body{margin:0;width:1080px;height:${h}px;overflow:hidden;background:#000}
  img{width:1080px;height:${h}px;object-fit:cover;object-position:center ${pos};filter:contrast(1.03) saturate(1.04)}
  .fade{position:absolute;left:0;right:0;bottom:0;height:160px;background:linear-gradient(transparent,rgba(0,0,0,.35))}
  ${WM}</style></head><body><img src="${img}"><div class="fade"></div><div class="wm">FAMÍLIA BASSUALDO</div></body></html>`;

// Criativo no padrão da página: título branco (leve + negrito) e caixa branca com final em negrito.
const criativo = (img) => `<!DOCTYPE html><html><head><style>
  html,body{margin:0;width:1080px;height:1350px;overflow:hidden;background:#000;font-family:'Inter'}
  img{position:absolute;inset:0;width:1080px;height:1350px;object-fit:cover;object-position:center 100%}
  .shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0) 55%,rgba(0,0,0,.5) 100%)}
  .wm{bottom:auto;top:34px}
  .t{position:absolute;left:0;right:0;top:1040px;text-align:center;color:#fff;font-size:78px;letter-spacing:-1px;
     text-shadow:0 3px 18px rgba(0,0,0,.55)}
  .t span{font-weight:300} .t b{font-weight:800}
  .box{position:absolute;left:80px;right:80px;top:1150px;background:#fff;color:#111;text-align:center;
       font-size:34px;line-height:1.26;padding:20px 30px;text-wrap:balance}
  .box b{font-weight:800}
  ${WM}</style></head><body><img src="${img}"><div class="shade"></div>
  <div class="t"><span>Isso é </span><b>riqueza</b></div>
  <div class="box">Um dia você daria tudo por mais um abraço desses. Não espere esse dia chegar pra perceber <b>que você já é rico.</b></div>
  <div class="wm">FAMÍLIA BASSUALDO</div></body></html>`;

(async () => {
  fs.mkdirSync(path.join(D, 'artes'), { recursive: true });
  const b = await chromium.launch();
  for (const [id, f, hh, pos] of VIRAIS) {
    const [w, h0] = size(f);
    const h = hh || Math.round(1080 * h0 / w);
    const p = await b.newPage({ viewport: { width: 1080, height: h } });
    await p.setContent(viral(b64(f), h, pos));
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: path.join(D, 'artes', id + '.jpg'), type: 'jpeg', quality: 93 });
    console.log(id, h);
    await p.close();
  }
  const p = await b.newPage({ viewport: { width: 1080, height: 1350 } });
  await p.setContent(criativo(b64('orig/v4_unsplash.jpg')));
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: path.join(D, 'artes', 'v4.jpg'), type: 'jpeg', quality: 93 });
  console.log('v4');
  await b.close();
})();
