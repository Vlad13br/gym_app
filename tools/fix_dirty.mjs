// Чистить брудні кадри Workout Guide (дірки й тіні в лініях): розмити, відсікти, обвести. node fix_dirty.mjs <тека db> кадр...
// CH: шлях до Chromium; потрібні playwright-core і potrace. Результат у <db>/fixed
import { chromium } from 'playwright-core';
import potrace from 'potrace';
import fs from 'node:fs';
const db = process.argv[2]; fs.mkdirSync(db + '/fixed', { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CH, args: ['--no-sandbox'] }), p = await b.newPage();
for (const name of process.argv.slice(3)) {
  const d = [...fs.readFileSync(`${db}/wg/${name}.svg`, 'utf8').matchAll(/ d="([^"]+)"/g)].map(m => m[1]).join('');
  const url = await p.evaluate(async d => {
    const N = 1536, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
    const im = new Image(); im.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${N}" height="${N}" viewBox="0 0 512 512"><path fill-rule="evenodd" d="${d}"/></svg>`); await im.decode();
    g.fillStyle = '#fff'; g.fillRect(0, 0, N, N); g.filter = 'blur(3.9px)'; g.drawImage(im, 0, 0);
    const px = g.getImageData(0, 0, N, N); for (let i = 0; i < N * N; i++) { const v = px.data[i * 4] < 140 ? 0 : 255; px.data.set([v, v, v, 255], i * 4); }
    g.filter = 'none'; g.putImageData(px, 0, 0); return c.toDataURL('image/png');
  }, d);
  const svg = await new Promise((ok, no) => potrace.trace(Buffer.from(url.split(',')[1], 'base64'), { turdSize: 60, optTolerance: .6, threshold: 128 }, (e, s) => e ? no(e) : ok(s)));
  fs.writeFileSync(`${db}/fixed/${name}.svg`, svg.replace(/ d="([^"]+)"/, (_, x) => ` d="${x.replace(/-?\d+\.?\d*/g, n => (n / 3).toFixed(2))}"`));
}
await b.close();
