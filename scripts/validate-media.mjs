// Confere hashes, resolução, FPS e duração das mídias servidas contra a proveniência V8 (handoff/PROVENIENCIA.md).
// Uso: npm run validate:media   (requer ffprobe no PATH para as checagens de FPS/duração)
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const EXPECT = {
  'public/media/hero-1080.mp4': { sha256: 'dd376a76b27e9cc36b0312b1ff3a6d7451de72fa1ee429559fcdb10439b5f811', w: 1920, h: 1080, fps: '60/1', dur: 27.633 },
  'public/media/hero-720.mp4': { sha256: '7adf4781d6a776d2d53953366e7153dd3d33e753cd757ff376687b006c78bc92', w: 1280, h: 720, fps: '60/1', dur: 27.633 },
  'public/media/hero-2160.mp4': { sha256: '3914fb9f13a710a76eb2c991e4dab00fe24652fa94491fc375146196ae68750f', w: 3840, h: 2160, fps: '60/1', dur: 27.633 },
  'public/media/hero-poster.webp': { sha256: '0ff4ef38877d0cc6f3bfb27d2eb2ee8f1fdbb7cf0d690e3456fdee3a727fb356', maxBytes: 300 * 1024 },
  'public/media/jet-como-usar-1080.mp4': { sha256: 'ea6df84c5817ad7bc3b33aaaeb95f95d48ffcd0d9ee87a42124b3b7c424f3e07', w: 1920, h: 1080, fps: '30/1', dur: 119.165 },
  'public/media/jet-como-usar-poster.webp': { sha256: '376a78c2c39d16c1bf6bcf87738a1798f5929c358eaba72aaf8271e9f0c012ac', maxBytes: 300 * 1024 },
  // Primeira corrida (handoff/PRIMEIRA_CORRIDA.md)
  'public/first-ride/first-ride-bust-1080.mp4': { sha256: '0d449ede4a6117322f36961f9815770a9abaf8cab33b72495f2ee1cc312e6c47', w: 1080, h: 1080, fps: '24/1', dur: 3.792 },
  'public/first-ride/first-ride-bust-1440.mp4': { sha256: '815600af778330dba9a2ae017a2d651510e275efdc99f7af745e24a69e78d94b', w: 1440, h: 1440, fps: '24/1', dur: 3.792 },
  'public/first-ride/first-ride-bust-2160.mp4': { sha256: 'abc1d2c9eb1bef2ad4cb0ba07e1b77ee72ca838ac773c1746834be4bd7d58f94', w: 2160, h: 2160, fps: '24/1', dur: 3.792 },
  'public/first-ride/first-ride-bust-poster.webp': { sha256: 'f6de2702829479db446cb277e1863abe3287dbedcea80f70e929da4a3a292556', maxBytes: 60 * 1024 },
  'public/first-ride/first-ride-bust.json': { sha256: '58e81bc9d4bbc501365e704011bc55652b040a6e310b9ff1691cc64e4f8d862f' },
  'public/first-ride/first-ride-dive-brain.webp': { sha256: '21cd02a47ec773dc52019ab72af3e09119cab4ff39ea490fbf5172b5a44412f6', maxBytes: 200 * 1024 },
  'public/first-ride/rule-01-age-800.webp': { sha256: 'c6361e8f37b89ff59a1f2be3205a76c17e7005f2af5483686d774ec36f5f4d9e', maxBytes: 80 * 1024 },
  'public/first-ride/rule-01-age.webp': { sha256: '802aa3b2b6a98c37fb1cfd0d90da8c825f59659be112e1dd02524a0e92c5b975', maxBytes: 220 * 1024 },
  'public/first-ride/rule-02-license-800.webp': { sha256: 'e224967d3508df52d1b1d57bf1cfd71a40fec269f8ec35f028b7c6cd41ccf634', maxBytes: 80 * 1024 },
  'public/first-ride/rule-02-license.webp': { sha256: '606976cb02cc6874b17365abdfd9cd820f4ba0b38827904942bd9e61a22e6d64', maxBytes: 220 * 1024 },
  'public/first-ride/rule-03-speed-800.webp': { sha256: 'bf87cd2c9c074be36b29f782f5a4eb44074d2eb51cb3155e066c0e875eb5c638', maxBytes: 80 * 1024 },
  'public/first-ride/rule-03-speed.webp': { sha256: 'c27f7bd48e6100bdaf8fadfdce55307455dbb830cdc79ef1b8365bb57a344eb1', maxBytes: 220 * 1024 },
  'public/first-ride/rule-04-rider-800.webp': { sha256: '2fe918368ca9f1831b1c30f0764c4149b686e579ec5f6a2b1c99ac88bfa50714', maxBytes: 80 * 1024 },
  'public/first-ride/rule-04-rider.webp': { sha256: '4e1d52196999c1a6638df44a985d2de15da46de4da7c1aa71358e117e7049b3e', maxBytes: 220 * 1024 },
  'public/first-ride/rule-05-alcohol-800.webp': { sha256: '19c5ae166caac8ebdb8be071e8749c3148d5ff1216cf33529e96a04c5d67777e', maxBytes: 80 * 1024 },
  'public/first-ride/rule-05-alcohol.webp': { sha256: '735572b4c6905c789e8a1b38e6ee7b4487949607c42dfe58640ad4073a98fc91', maxBytes: 220 * 1024 },
  'public/first-ride/rule-06-parking-800.webp': { sha256: '624b0b6baa37134cd6b6d4e7652fd0598deadfffc827dd42d35a1170623be63a', maxBytes: 80 * 1024 },
  'public/first-ride/rule-06-parking.webp': { sha256: 'daaf37802bed6b1f561e084c461661d622cd5da12188f1815f05173980eb3aa3', maxBytes: 220 * 1024 },
};
let fail = 0;
const hasProbe = (() => { try { execFileSync('ffprobe', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } })();
for (const [file, e] of Object.entries(EXPECT)) {
  const buf = readFileSync(file), sha = createHash('sha256').update(buf).digest('hex'), size = statSync(file).size;
  const errs = [];
  if (sha !== e.sha256) errs.push(`sha256 ${sha}`);
  if (e.maxBytes && size > e.maxBytes) errs.push(`tamanho ${size} > ${e.maxBytes}`);
  if (hasProbe && e.w) {
    const out = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate:format=duration', '-of', 'json', file]).toString();
    const j = JSON.parse(out), s = j.streams[0], d = +j.format.duration;
    if (s.width !== e.w || s.height !== e.h) errs.push(`resolução ${s.width}x${s.height}`);
    if (s.r_frame_rate !== e.fps) errs.push(`fps ${s.r_frame_rate}`);
    if (Math.abs(d - e.dur) > 0.05) errs.push(`duração ${d}`);
  }
  console.log(`${errs.length ? 'FALHA' : 'ok   '} ${file} ${(size / 1048576).toFixed(2)} MB${errs.length ? ' — ' + errs.join('; ') : ''}`);
  if (errs.length) fail++;
}
// Cenas em peças da Primeira corrida: cada peça listada existe, bate com os bytes do manifesto e a cena cabe no orçamento.
{
  const parts = JSON.parse(readFileSync('public/first-ride/parts/rule-parts.json', 'utf8'));
  for (const [scene, d] of Object.entries(parts)) {
    let big = 0, small = 0; const errs = [];
    for (const q of [...d.parts, d.ground].filter(Boolean)) {
      for (const [url, bytes] of [[q.file, q.bytes], [q.file800, q.bytes800]]) {
        const f = 'public' + url; let size = -1; try { size = statSync(f).size; } catch {}
        if (size !== bytes) errs.push(`${url} ${size < 0 ? 'ausente' : size + ' B ≠ ' + bytes}`);
        if (url === q.file) big += size; else small += size;
      }
    }
    if (big > 240000 || small > 90000) errs.push(`orçamento ${big}/${small} B`);
    console.log(`${errs.length ? 'FALHA' : 'ok   '} parts/${scene} ${d.parts.length} peças + chão, ${(big / 1024).toFixed(0)}/${(small / 1024).toFixed(0)} KB${errs.length ? ' — ' + errs.join('; ') : ''}`);
    if (errs.length) fail++;
  }
}
if (!hasProbe) console.log('aviso: ffprobe ausente — FPS/duração não conferidos');
process.exit(fail ? 1 : 0);
