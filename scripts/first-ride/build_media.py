"""Mídia do capítulo "Primeira corrida": busto real (vídeo de referência 4K fornecido pelo usuário via prompt MotionSites)
com um cérebro de vidro luminoso composto QUADRO A QUADRO dentro da cabeça, girando e mudando de luz junto com o rosto.

Pipeline (reprodutível):
  1. decodifica a fonte a partir do quadro 6 (os 6 primeiros têm fade-in do fundo) em 1920×1080;
  2. rastreia o crânio em cada quadro (silhueta escura sobre o fundo claro) e suaviza a trajetória;
  3. estima o giro da cabeça por quadro (keyframes medidos visualmente, interpolação suave) e renderiza o cérebro
     (scripts/first-ride/brain/render.mjs + brain.html) com a câmera nesse ângulo e a fase do giro;
  4. compõe por mistura "screen" mascarada pela parte ESCURA da cabeça (o fundo claro e os reflexos não mudam),
     com halo interno desfocado sem bordas;
  5. compõe em 4K NATIVO num recorte quadrado 2160×2160 do busto (sem ampliar nada) e codifica derivados web
     intra-only (cada quadro é keyframe → scrub instantâneo) em 2160/1440/1080, camada de pulso 720², pôster e metadados.

Uso:
  python3 scripts/first-ride/build_brain.py /tmp/fr/brain-hi.glb
  python3 scripts/first-ride/build_media.py /caminho/fonte-4k.mp4 /tmp/fr/brain-hi.glb /tmp/fr
Saída: public/first-ride/first-ride-bust-{2160,1440,1080}.mp4, first-ride-brain-pulse-720.mp4, first-ride-bust-poster.webp,
      first-ride-bust.json  (REUSE_BRAIN=1 reaproveita os renders do cérebro já gerados no workdir)
"""
import json
import os
import subprocess
import sys

import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'first-ride')
W, H = 1920, 1080
TRIM = 6
# giro do rosto (graus; negativo = olhando para a esquerda), medido nos quadros 0,10,…,90 após o corte
YAW_KEYS = [(0, -82), (10, -62), (20, -32), (30, -3), (40, 28), (50, 52), (60, 64), (70, 68), (80, 70), (90, 70)]
# calibração no quadro 0 (perfil): centro do cérebro em px 1080p e escala do sprite de 768 px
BRAIN_AT_0 = (1322, 262)
SPRITE = 1536          # render do cérebro em px (equivale ao sprite de 768 no 1080p, agora em 4K)
SCALE = .56
SX = 2                 # 1080p (rastreamento) → 4K (composição)
SRC_W, SRC_H = 3840, 2160
CROP = 2160            # recorte quadrado nativo 4K no busto
BRAIN_K, GLOW_K = .66, .34


def run(*cmd):
    subprocess.run(cmd, check=True)


def yaw_deg(i):
    for (a, ya), (b, yb) in zip(YAW_KEYS, YAW_KEYS[1:]):
        if a <= i <= b:
            t = (i - a) / (b - a)
            t = t * t * (3 - 2 * t)
            return ya + (yb - ya) * t
    return YAW_KEYS[-1][1]


def track(lum):
    """Topo e centro horizontal do crânio a partir da silhueta escura (lum < .5) na metade superior direita."""
    x0 = int(W * .45)
    dark = lum[: H // 2, x0:] < .5
    rows = np.where(dark.sum(1) >= 8)[0]
    top = int(rows[0])
    band = dark[top + int(H * .015): top + int(H * .07)]   # só a calota: rosto e orelha não puxam o centro
    xs = [np.where(r)[0] for r in band if r.any()]
    cx = float(np.mean([(r[0] + r[-1]) / 2 for r in xs])) + x0
    return top, cx


def smooth(v, k=5):
    v = np.asarray(v, float)
    pad = np.pad(v, k // 2, mode='edge')
    return np.convolve(pad, np.ones(k) / k, mode='valid')


def main(src, glb, work):
    frames_dir, brain_dir = (os.path.join(work, d) for d in ('src', 'brain4k'))
    for d in (frames_dir, brain_dir, OUT):
        os.makedirs(d, exist_ok=True)
    run('ffmpeg', '-loglevel', 'error', '-y', '-i', src, '-vf',
        f'trim=start_frame={TRIM},setpts=PTS-STARTPTS,scale={W}:{H}:flags=lanczos', os.path.join(frames_dir, 'f%03d.png'))
    names = sorted(os.listdir(frames_dir))
    n = len(names)
    lums, tops, cxs = [], [], []
    for name in names:
        img = np.asarray(Image.open(os.path.join(frames_dir, name)).convert('RGB')).astype(np.float32) / 255
        lum = img.mean(-1)
        top, cx = track(lum)
        tops.append(top); cxs.append(cx)
    tops, cxs = smooth(tops), smooth(cxs)
    yaws = [yaw_deg(i) for i in range(n)]
    s0 = np.sin(np.radians(yaws[0]))
    d0 = (BRAIN_AT_0[0] - cxs[0], BRAIN_AT_0[1] - tops[0])
    plan = []
    for i in range(n):
        y = np.radians(yaws[i])
        plan.append({'i': i, 'yaw': float(-y), 'phase': i / (n - 1),
                     'x': float(cxs[i] + d0[0] * np.sin(y) / s0), 'y': float(tops[i] + d0[1])})
    with open(os.path.join(work, 'frames.json'), 'w') as f:
        json.dump(plan, f)
    if not os.environ.get('REUSE_BRAIN'):
        env = dict(os.environ, BRAIN_SIZE=str(SPRITE))
        subprocess.run(['node', os.path.join(ROOT, 'scripts/first-ride/brain/render.mjs'), glb, os.path.join(work, 'frames.json'), brain_dir],
                       check=True, env=env)
    # ---- composição em 4K NATIVO, recortada no busto (quadrado 2160×2160: o resto do quadro é só fundo liso) ----
    x0 = int(round(np.mean([p['x'] for p in plan]) * SX - CROP / 2))
    x0 = max(0, min(SRC_W - CROP, x0))
    reader = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-i', src, '-vf',
                               f'trim=start_frame={TRIM},setpts=PTS-STARTPTS,crop={CROP}:{CROP}:{x0}:0',
                               '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
    enc = ['-an', '-c:v', 'libx264', '-preset', 'slow', '-g', '1', '-keyint_min', '1', '-sc_threshold', '0',
           '-pix_fmt', 'yuv420p', '-movflags', '+faststart']
    sizes = ((2160, 20), (1440, 21), (1080, 22))
    split = f"[0]split={len(sizes)}" + ''.join(f'[s{i}]' for i in range(len(sizes))) + ';' + ';'.join(
        f'[s{i}]scale={sz}:{sz}:flags=lanczos[o{i}]' for i, (sz, _) in enumerate(sizes))
    outs = []
    for i, (sz, crf) in enumerate(sizes):
        outs += ['-map', f'[o{i}]', *enc, '-crf', str(crf), os.path.join(OUT, f'first-ride-bust-{sz}.mp4')]
    writer = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{CROP}x{CROP}',
                               '-r', '24', '-i', '-', '-filter_complex', split, *outs], stdin=subprocess.PIPE)
    PS = 720
    pwriter = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{PS}x{PS}',
                                '-r', '24', '-i', '-', *enc, '-crf', '24', os.path.join(OUT, 'first-ride-brain-pulse-720.mp4')],
                               stdin=subprocess.PIPE)
    size = int(SPRITE * SCALE)          # sprite em px 4K
    nbytes = CROP * CROP * 3
    head = []
    for p in plan:
        buf = reader.stdout.read(nbytes)
        if len(buf) < nbytes:
            break
        frame = np.frombuffer(buf, np.uint8).reshape(CROP, CROP, 3).astype(np.float32) / 255
        cx, cy = p['x'] * SX - x0, p['y'] * SX
        head.append({'x': round(cx / CROP, 4), 'y': round(cy / CROP, 4)})
        sprite = Image.open(os.path.join(brain_dir, f"b{p['i']:03d}.png")).convert('RGB').resize((size, size), Image.LANCZOS)
        layer = Image.new('RGB', (CROP, CROP))
        layer.paste(sprite, (int(round(cx - size / 2)), int(round(cy - size / 2))))
        brain = np.asarray(layer).astype(np.float32) / 255
        glow = np.asarray(layer.filter(ImageFilter.GaussianBlur(26 * SX))).astype(np.float32) / 255
        lum = frame.mean(-1)
        mask = np.asarray(Image.fromarray((np.clip((.6 - lum) / .35, 0, 1) * 255).astype(np.uint8)).filter(
            ImageFilter.GaussianBlur(2 * SX))).astype(np.float32)[..., None] / 255
        add = np.clip(brain * BRAIN_K + glow * GLOW_K, 0, 1) * mask
        out = 1 - (1 - frame) * (1 - add)
        o8 = (out * 255 + .5).astype(np.uint8)
        writer.stdin.write(o8.tobytes())
        if p['i'] == 0:
            Image.fromarray(o8).resize((1080, 1080), Image.LANCZOS).save(os.path.join(OUT, 'first-ride-bust-poster.webp'), quality=84)
        # camada só de luz do cérebro (pulso/flare em runtime, blend "screen" sobre o busto), em 720²
        small = layer.resize((PS, PS), Image.LANCZOS)
        k = PS / CROP
        sb = np.asarray(small).astype(np.float32) / 255
        sg = np.asarray(small.filter(ImageFilter.GaussianBlur(26 * SX * k))).astype(np.float32) / 255
        sh = np.asarray(small.filter(ImageFilter.GaussianBlur(64 * SX * k))).astype(np.float32) / 255
        sm = np.asarray(Image.fromarray((mask[..., 0] * 255).astype(np.uint8)).resize((PS, PS), Image.LANCZOS)).astype(np.float32)[..., None] / 255
        light = np.clip(sb * .5 + sg * .95 + sh * .7, 0, 1) * sm
        pwriter.stdin.write((light * 255 + .5).astype(np.uint8).tobytes())
    for proc in (writer, pwriter):
        proc.stdin.close(); proc.wait()
    reader.stdout.close(); reader.wait()
    meta = {'frames': len(head), 'fps': 24, 'duration': len(head) / 24, 'width': CROP, 'height': CROP, 'crop': [x0, 0, CROP, CROP],
            'source': [SRC_W, SRC_H], 'background': '#f1eff9', 'profileFrame': 0, 'yawDeg': [round(v, 1) for v in yaws], 'head': head}
    with open(os.path.join(OUT, 'first-ride-bust.json'), 'w') as f:
        json.dump(meta, f)
    print('ok', len(head), 'frames, crop x0 =', x0)


if __name__ == '__main__':
    main(*sys.argv[1:4])
