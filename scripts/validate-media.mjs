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
if (!hasProbe) console.log('aviso: ffprobe ausente — FPS/duração não conferidos');
process.exit(fail ? 1 : 0);
