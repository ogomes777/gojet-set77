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
  'public/first-ride/rule-01-age-800.webp': { sha256: '99f4a517c3b95585f3f59591bcccc431a253c0315db82be648640ed82a5db160', maxBytes: 80 * 1024 },
  'public/first-ride/rule-01-age.webp': { sha256: '508ac997df3856241d71663212454417dd09ed2e088c7f9a8d5eeda8817d7bf1', maxBytes: 220 * 1024 },
  'public/first-ride/rule-02-license-800.webp': { sha256: 'b85a458c96b32dd0c3c41894f8cd2b837e44fc4c85344a16dfdf65379bfe9ecb', maxBytes: 80 * 1024 },
  'public/first-ride/rule-02-license.webp': { sha256: '5953aa8f97c0be2fea02aaa9d3978f619762b9d9b7fe535dab2cebc9ff185976', maxBytes: 220 * 1024 },
  'public/first-ride/rule-03-speed-800.webp': { sha256: 'f173a01faeb40c89966fdb42cb35e5955c0710406f19e676e6f5b0006a321d15', maxBytes: 80 * 1024 },
  'public/first-ride/rule-03-speed.webp': { sha256: '3fbebd60efa2deb87f15d02724e55ed32711e9ef99a87cc277d88f0322042100', maxBytes: 220 * 1024 },
  'public/first-ride/rule-04-rider-800.webp': { sha256: '6b81a3fa23674281b11704c712e089a0d448e3d6631e72c7fa9d201d743e9ab8', maxBytes: 80 * 1024 },
  'public/first-ride/rule-04-rider.webp': { sha256: '90c7d6147db08d738e9e57fea2fe0b6dca652837de8dc64118b2137b1bbdd3b7', maxBytes: 220 * 1024 },
  'public/first-ride/rule-05-alcohol-800.webp': { sha256: '661601649e07f2ca89c28599747f6e6308814028745d9f0f4a642f8f5ce77a22', maxBytes: 80 * 1024 },
  'public/first-ride/rule-05-alcohol.webp': { sha256: '978254266bcec396e0d63182b93df39f1711885a8634c04e9fe58525f84e38b6', maxBytes: 220 * 1024 },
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
