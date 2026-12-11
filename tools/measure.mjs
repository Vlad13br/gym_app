// Міряє товщину ліній і межі малюнків у браузері: node measure.mjs raw.json ink.json (CH: шлях до Chromium)
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const raw = JSON.parse(fs.readFileSync(process.argv[2])), b = await chromium.launch({ executablePath: process.env.CH, args: ['--no-sandbox'] }), p = await b.newPage();
const out = await p.evaluate(async raw => {
  const res = {}, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
  const paint = async (svg, N) => { const im = new Image(); im.src = 'data:image/svg+xml,' + encodeURIComponent(svg); await im.decode(); c.width = c.height = N; g.clearRect(0, 0, N, N); g.drawImage(im, 0, 0, N, N); return g.getImageData(0, 0, N, N).data; };
  for (const [id, r] of Object.entries(raw)) {
    const [x, y, w, h] = r.vb.split(/\s+/).map(Number), S = Math.max(w, h) * 1.6, X = x + w / 2 - S / 2, Y = y + h / 2 - S / 2, N = 1600, u = S / N;
    const wrap = (s, rule) => `<svg xmlns="http://www.w3.org/2000/svg" width="${N}" height="${N}" viewBox="${X} ${Y} ${S} ${S}" fill-rule="${rule}">${s.replace(/LW/g, '')}</svg>`;
    const rule = r.src == 'ek' ? 'nonzero' : 'evenodd'; let l = N, t = N, R = 0, B = 0; const have = [];
    for (let j = 0; j < r.full.length; j++) {
      if (r.src != 'own') {
        const d = await paint(wrap(r.base[j], rule), N); // товщина в точці: менший із проміжків по горизонталі й вертикалі, дірки до 4 точок не рахуємо
        const on = new Uint8Array(N * N), run = new Uint16Array(N * N).fill(9999);
        for (let i = 0; i < N * N; i++) on[i] = d[i * 4 + 3] > 100 ? 1 : 0;
        for (const [s1, s2] of [[N, 1], [1, N]]) for (let q = 0; q < N; q++) for (let k = 0; k < N; k++) {
          if (!on[q * s1 + k * s2]) continue;
          let e = k, gap = 0; for (let z = k; z < N && gap <= 4; z++) on[q * s1 + z * s2] ? (e = z, gap = 0) : gap++;
          for (let z = k; z <= e; z++) { const at = q * s1 + z * s2; if (run[at] > e - k + 1) run[at] = e - k + 1; }
          k = e;
        }
        const list = []; for (let i = 0; i < N * N; i++) if (on[i]) list.push(run[i]);
        list.sort((m, n) => m - n); have.push(list[list.length >> 1] * .85 * u);
      }
      const d = await paint(wrap(r.full[j], rule), N);
      for (let i = 3, k = 0; i < d.length; i += 4, k++) if (d[i] > 40) { const px = k % N, py = k / N | 0; if (px < l) l = px; if (px > R) R = px; if (py < t) t = py; if (py > B) B = py; }
    }
    const pad = Math.max(R - l, B - t) * .025;
    res[id] = { have, box: [X + (l - pad) * u, Y + (t - pad) * u, (R - l + 2 * pad) * u, (B - t + 2 * pad) * u] };
  }
  return res;
}, raw);
fs.writeFileSync(process.argv[3], '{\n' + Object.entries(out).map(([k, v]) => `"${k}": ${JSON.stringify(v, (_, n) => typeof n == 'number' ? +n.toFixed(3) : n)}`).join(',\n') + '\n}\n');
const rel = k => Object.entries(out).filter(([i]) => raw[i].src == k).flatMap(([, v]) => v.have.map(h => h / Math.max(v.box[2], v.box[3]))).sort((a, b) => a - b);
for (const k of ['ek', 'wg', 'oea']) { const r = rel(k); console.log(k, r.length, r[0]?.toFixed(4), r[r.length >> 1]?.toFixed(4), r.at(-1)?.toFixed(4)); }
await b.close();
