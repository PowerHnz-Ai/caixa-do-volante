// Monta a versão instalável (PWA) a partir da página do artefato.
// Uso: node montar-app.js <pagina.html> <pasta de saída>
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const [,, pagePath, outDir] = process.argv;
const page = fs.readFileSync(pagePath, 'utf8');
if (page.includes('/*__CALC__*/')) throw new Error('página ainda sem as contas montadas');

// ---------- página ----------
const cut = page.indexOf('</style>') + 8;
const headPart = page.slice(0, cut).replace(/<meta name="claude:viewport-fit-sides"[^>]*>\s*/, '');
const bodyPart = page.slice(cut);
const versao = crypto.createHash('sha1').update(page).digest('hex').slice(0, 10);
const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Volante">
<meta name="theme-color" content="#0B1220">
<meta name="format-detection" content="telephone=no">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<link rel="icon" type="image/png" href="icon-192.png">
<style>:root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0;font:14px system-ui,sans-serif}img{max-width:100%}[hidden]{display:none!important}</style>
${headPart}
<style>body::before{background:#0B1220}</style>
</head>
<body>
${bodyPart.trim()}
<script>if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('sw.js').catch(function(){})})}</script>
</body>
</html>
`;

// ---------- funcionamento sem internet ----------
const sw = `// Caixa do Volante: guarda o app no aparelho para abrir sem internet. Versão ${versao}
const V='cv-${versao}';
const SHELL=['./','./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png','./apple-touch-icon.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url),fonte=u.hostname==='fonts.googleapis.com'||u.hostname==='fonts.gstatic.com';
  if(u.origin!==location.origin&&!fonte)return;
  // a página vem da rede quando há internet (pega versões novas) e do aparelho quando não há
  if(r.mode==='navigate'){
    e.respondWith(fetch(r).then(res=>{if(res.ok){const cp=res.clone();caches.open(V).then(c=>c.put('./index.html',cp))}return res}).catch(()=>caches.match('./index.html')));
    return;
  }
  e.respondWith(caches.match(r).then(hit=>hit||fetch(r).then(res=>{if(res.ok||res.type==='opaque'){const cp=res.clone();caches.open(V).then(c=>c.put(r,cp))}return res})));
});
`;

const manifest = {
  name: 'Caixa do Volante', short_name: 'Volante',
  description: 'Controle de ganhos, km e despesas para motorista de aplicativo com carro alugado.',
  lang: 'pt-BR', start_url: './', scope: './', display: 'standalone', orientation: 'portrait',
  background_color: '#0B1220', theme_color: '#0B1220',
  icons: [
    { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};

// ---------- ícone: velocímetro branco sobre azul ----------
function crc32(buf) { let crc = ~0; for (let n = 0; n < buf.length; n++) { let c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return ~crc >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); }
function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
function distSeg(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))); return Math.hypot(px - ax - t * dx, py - ay - t * dy); }
function icone(S) {
  const buf = Buffer.alloc(S * S * 4), SS = 3, cx = 0.5, cy = 0.63, R = 0.3, T = 0.045;
  const frac = 0.68, ang = Math.PI * (1 - frac); // ponteiro e parte preenchida do arco
  const nx = cx + 0.215 * Math.cos(ang), ny = cy - 0.215 * Math.sin(ang);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let r = 0, g = 0, b = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const u = (x + (sx + 0.5) / SS) / S, v = (y + (sy + 0.5) / SS) / S, t = (u + v) / 2;
      let cr = 30 + (37 - 30) * t, cg = 58 + (99 - 58) * t, cb = 138 + (235 - 138) * t; // #1E3A8A → #2563EB
      const dx = u - cx, dy = v - cy, d = Math.hypot(dx, dy);
      let a = 0;
      if (dy <= 0 && Math.abs(d - R) <= T) { const th = Math.atan2(-dy, dx); a = th >= ang ? 1 : 0.38; } // semicírculo: cheio até o ponteiro, claro depois
      if (Math.hypot(u - (cx - R), v - cy) <= T) a = Math.max(a, 1);          // ponta arredondada esquerda
      if (Math.hypot(u - (cx + R), v - cy) <= T) a = Math.max(a, 0.38);       // ponta arredondada direita
      if (distSeg(u, v, cx, cy, nx, ny) <= 0.022) a = 1;                       // ponteiro
      if (d <= 0.06) a = 1;                                                    // eixo
      cr += (255 - cr) * a; cg += (255 - cg) * a; cb += (255 - cb) * a;
      r += cr; g += cg; b += cb;
    }
    const i = (y * S + x) * 4, n = SS * SS; buf[i] = Math.round(r / n); buf[i + 1] = Math.round(g / n); buf[i + 2] = Math.round(b / n); buf[i + 3] = 255;
  }
  return png(S, S, buf);
}

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'index.html'), html);
fs.writeFileSync(path.join(outDir, 'sw.js'), sw);
fs.writeFileSync(path.join(outDir, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2));
fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), icone(180));
fs.writeFileSync(path.join(outDir, 'icon-192.png'), icone(192));
fs.writeFileSync(path.join(outDir, 'icon-512.png'), icone(512));
console.log('app montado em', outDir, '| versão', versao, '|', fs.readdirSync(outDir).map(f => f + ' ' + fs.statSync(path.join(outDir, f)).size + 'b').join(', '));
