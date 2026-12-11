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
  'public/first-ride/first-ride-brain-pulse-720.mp4': { sha256: '84e36e7a75aec0c305f893de8d25bb2339ce7c74af89eeca390acebf802e88c5', w: 720, h: 720, fps: '24/1', dur: 3.792 },
  'public/first-ride/first-ride-bust-1080.mp4': { sha256: '0d449ede4a6117322f36961f9815770a9abaf8cab33b72495f2ee1cc312e6c47', w: 1080, h: 1080, fps: '24/1', dur: 3.792 },
  'public/first-ride/first-ride-bust-1440.mp4': { sha256: '815600af778330dba9a2ae017a2d651510e275efdc99f7af745e24a69e78d94b', w: 1440, h: 1440, fps: '24/1', dur: 3.792 },
  'public/first-ride/first-ride-bust-2160.mp4': { sha256: 'abc1d2c9eb1bef2ad4cb0ba07e1b77ee72ca838ac773c1746834be4bd7d58f94', w: 2160, h: 2160, fps: '24/1', dur: 3.792 },
  'public/first-ride/first-ride-bust-poster.webp': { sha256: 'f6de2702829479db446cb277e1863abe3287dbedcea80f70e929da4a3a292556', maxBytes: 60 * 1024 },
  'public/first-ride/first-ride-bust.json': { sha256: 'd54eb8c7ba45356d3762f292d4d2721ea4b90275ea009e6fcf435aafbba9ab8b' },
  'public/first-ride/rule-01-age-800.webp': { sha256: '6c22971f323e009d6e25ba791f95e55e29adf32ff414deae13a37007ed81e921', maxBytes: 80 * 1024 },
  'public/first-ride/rule-01-age.webp': { sha256: 'f81cba75929373672eee509b95a3acd00254d66b26a44506abf2dd804808f351', maxBytes: 220 * 1024 },
  'public/first-ride/rule-02-license-800.webp': { sha256: '6be08a77c8ca760d7e4887a647f6d2c44462bf38810e42bf02da4ba92c61e16d', maxBytes: 80 * 1024 },
  'public/first-ride/rule-02-license.webp': { sha256: 'c8457ebd9d3254b4e1f1d98f99495a0517d024189355bcff80fa32007ad98b64', maxBytes: 220 * 1024 },
  'public/first-ride/rule-03-speed-800.webp': { sha256: 'c4d2b4a0ba357640e48ee749f74427ac263d835d3a526e07bd0a374ff5aa5062', maxBytes: 80 * 1024 },
  'public/first-ride/rule-03-speed.webp': { sha256: 'affb0c036c9638f641cced5b1e06655180737bbc7aeb5005807bb2835950a39e', maxBytes: 220 * 1024 },
  'public/first-ride/rule-04-rider-800.webp': { sha256: 'e30ba805a2f4843dd05329ef11fa0728d45e5244402957cf80251511218525fd', maxBytes: 80 * 1024 },
  'public/first-ride/rule-04-rider.webp': { sha256: '162af40e435b08b663741d23e704c6b5613a48dd57558260c4c74df7aa408219', maxBytes: 220 * 1024 },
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
if (!hasProbe) console.log('aviso: ffprobe ausente — FPS/duração não conferidos');
process.exit(fail ? 1 : 0);
