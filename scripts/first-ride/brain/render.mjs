// Renderiza a sequência do cérebro (PNG por quadro) para build_media.py.
// Uso: node scripts/first-ride/brain/render.mjs <brain-hi.glb> <frames.json> <outdir>
//   frames.json = [{ "i": 0, "yaw": 1.43, "phase": 0 }, ...]   (yaw = ângulo da câmera em rad)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [glb, framesFile, outdir] = process.argv.slice(2);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
const frames = JSON.parse(fs.readFileSync(framesFile, 'utf8'));
fs.mkdirSync(outdir, { recursive: true });
const types = { '.js': 'text/javascript', '.html': 'text/html', '.glb': 'model/gltf-binary' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const file = u === '/__brain.glb' ? glb : path.join(root, u);
  fs.readFile(file, (e, b) => { if (e) { res.statusCode = 404; return res.end(); } res.setHeader('content-type', types[path.extname(file)] || 'application/octet-stream'); res.end(b); });
});
await new Promise((ok) => server.listen(0, ok));
const port = server.address().port;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.error('pageerror', e.message));
await page.goto(`http://localhost:${port}/scripts/first-ride/brain/brain.html?glb=/__brain.glb&size=${process.env.BRAIN_SIZE || 768}`);
await page.waitForFunction('window.__ready', null, { timeout: 120000 });
for (const f of frames) {
  const url = await page.evaluate(([y, p]) => window.draw(y, p), [f.yaw, f.phase]);
  fs.writeFileSync(path.join(outdir, `b${String(f.i).padStart(3, '0')}.png`), Buffer.from(url.split(',')[1], 'base64'));
}
await browser.close(); server.close();
console.log(`rendered ${frames.length} frames → ${outdir}`);
