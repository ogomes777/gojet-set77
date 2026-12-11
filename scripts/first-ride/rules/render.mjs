#!/usr/bin/env node
// GOJET — "Primeira corrida" rule artworks: reproducible render pipeline.
//
//   Command (from the repo root):
//     node scripts/first-ride/rules/render.mjs            # all six scenes
//     node scripts/first-ride/rules/render.mjs 3 5        # only scenes 3 and 5
//   Options (env): SS=2 (supersampling factor), PREVIEW_DIR=<dir> (QA JPG composites + PNG masters),
//                  DRAFT=1 (800x600, no supersampling, nothing written to public/)
//
// What it does:
//   - serves the repo root over a tiny node:http static server (so /node_modules/three/... and
//     /public/product/jet-rig.glb resolve),
//   - opens scripts/first-ride/rules/render.html?scene=N in Playwright Chromium (SwiftShader WebGL),
//   - the page renders one frame (three.js), does supersampling + bloom + premultiplied->straight
//     alpha conversion, and hands back raw RGBA pixels (1600x1200 and 800x600),
//   - writes lossless PNGs, encodes WebP with alpha via ffmpeg (quality stepped down to fit the
//     byte budget: <=220 KB @1600, <=80 KB @800) into public/first-ride/,
//   - writes QA previews composited over #eeedf3 and #f5f7fa (JPG) into PREVIEW_DIR.
//
// Why raw pixels instead of a canvas screenshot: the WebGL canvas holds premultiplied colour, and
// additive glows there have colour > alpha. Reading pixels and converting explicitly
// (alpha' = max(alpha, max(rgb)), rgb' = rgb / alpha') avoids dark halos / fringes that a
// premultiplied->straight round-trip through a screenshot produces at low alpha.
// A visual copy of every frame is still painted on a 2D canvas (#out) for in-browser debugging.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const OUT = path.join(ROOT, 'public/first-ride');
const PREVIEW = process.env.PREVIEW_DIR || path.join(os.tmpdir(), 'gojet-first-ride-rules-preview');
const SS = Number(process.env.SS || 2);
const DRAFT = process.env.DRAFT === '1'; // quick look: 800x600, ss=1, no WebP written
const SIZE = DRAFT ? '&w=800&h=600' : '';
const NAMES = { 1: 'rule-01-age', 2: 'rule-02-license', 3: 'rule-03-speed', 4: 'rule-04-rider', 5: 'rule-05-alcohol', 6: 'rule-06-parking' };
const BUDGET = { full: 220000, half: 80000 }; // bytes
const scenes = process.argv.slice(2).length ? process.argv.slice(2).map(Number) : [1, 2, 3, 4, 5, 6];

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const f = path.join(ROOT, path.normalize(u));
  if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (e, d) => {
    if (e) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
    res.end(d);
  });
});

// minimal RGBA8 PNG encoder
function crc32(buf) { return zlib.crc32(buf) >>> 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

function ff(args) { execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' }); }
function toWebp(pngPath, webpPath, budget) {
  for (const q of [86, 82, 78, 74, 70, 65, 60, 55, 50, 45, 40]) {
    ff(['-i', pngPath, '-c:v', 'libwebp', '-lossless', '0', '-quality', String(q), '-compression_level', '6', '-pix_fmt', 'yuva420p', webpPath]);
    const size = fs.statSync(webpPath).size;
    if (size <= budget) return { q, size };
  }
  return { q: 40, size: fs.statSync(webpPath).size };
}
function previews(pngPath, base, w, h) {
  for (const [tag, bg] of [['eeedf3', '0xeeedf3'], ['f5f7fa', '0xf5f7fa']]) {
    ff(['-f', 'lavfi', '-i', `color=c=${bg}:s=${w}x${h}`, '-i', pngPath, '-filter_complex', '[0][1]overlay=format=auto', '-frames:v', '1', '-q:v', '3', path.join(PREVIEW, `${base}__on-${tag}.jpg`)]);
  }
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(PREVIEW, { recursive: true });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 }, deviceScaleFactor: 1 });
  page.on('console', (m) => console.log(`  [page] ${m.text()}`));
  page.on('pageerror', (e) => console.log(`  [pageerror] ${e.message}`));
  try {
    for (const n of scenes) {
      const base = NAMES[n] || `scene-${n}`;
      const t0 = Date.now();
      await page.goto(`http://127.0.0.1:${port}/scripts/first-ride/rules/render.html?scene=${n}&ss=${DRAFT ? 1 : SS}${SIZE}${process.env.EXTRA || ''}`);
      await page.waitForFunction('window.__done === true', null, { timeout: 15 * 60 * 1000, polling: 500 });
      const err = await page.evaluate('window.__error || null');
      if (err) throw new Error(`scene ${n}: ${err}`);
      const r = await page.evaluate('window.__result');
      const tmpDir = path.join(PREVIEW, 'png'); fs.mkdirSync(tmpDir, { recursive: true });
      const p1 = path.join(tmpDir, `${base}.png`), p2 = path.join(tmpDir, `${base}-800.png`);
      fs.writeFileSync(p1, png(r.w, r.h, Buffer.from(r.rgba, 'base64')));
      fs.writeFileSync(p2, png(r.w2, r.h2, Buffer.from(r.rgba2, 'base64')));
      previews(p1, base, r.w, r.h);
      if (DRAFT || !NAMES[n]) { console.log(`${base}: draft ${r.ms} (${Date.now() - t0}ms)`); continue; }
      const a = toWebp(p1, path.join(OUT, `${base}.webp`), BUDGET.full);
      const b = toWebp(p2, path.join(OUT, `${base}-800.webp`), BUDGET.half);
      console.log(`${base}: render ${r.ms[0]}ms post ${r.ms[1]}ms total ${Date.now() - t0}ms | 1600 q${a.q} ${a.size}B | 800 q${b.q} ${b.size}B`);
    }
  } finally {
    await browser.close();
    server.close();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
