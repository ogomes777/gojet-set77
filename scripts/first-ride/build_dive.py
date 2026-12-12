"""Still de alta resolução do mergulho ("entra na palavra → o cérebro"): no mergulho a câmera chega a ~3.7× sobre o busto,
o que ampliava o vídeo 4K muito além do nativo (cérebro borrado). Este still recompõe SÓ a região do cérebro no quadro
de frente (FRONT=30, o mesmo em que a cabeça fica travada durante o mergulho) com o cérebro renderizado nativo em 3072 px,
na mesma fórmula de build_media.py, em 2× o recorte 4K. A página o sobrepõe ao vídeo, alinhado, e o dissolve na saída.

Uso:
  BRAIN_SIZE=3072 node scripts/first-ride/brain/render.mjs brain-hi.glb front.json <work>/brain-front   (front.json = [frames.json[30]])
  ffmpeg -i fonte-4k.mp4 -vf "trim=start_frame=36,setpts=PTS-STARTPTS,crop=2160:2160:<x0>:0" -frames:v 1 <work>/frame30.png
  python3 scripts/first-ride/build_dive.py <work>
Saída: public/first-ride/first-ride-dive-brain.webp (+ região em first-ride-bust.json → "dive")
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'first-ride')
FRONT = 30
SPRITE, SCALE, SX, CROP = 1536, .56, 2, 2160      # mesmos de build_media.py
BRAIN_K, GLOW_K = .66, .34
UP = 2                                             # resolução do still em relação ao recorte 4K
REGION = (300, 0, 1520, 1120)                      # x, y, w, h no recorte 2160² (cobre o quadro inteiro no zoom máximo)


def main(work):
    meta_path = os.path.join(OUT, 'first-ride-bust.json')
    meta = json.load(open(meta_path))
    x0 = meta['crop'][0]
    p = json.load(open(os.path.join(work, 'frames.json')))[FRONT]
    cx, cy = p['x'] * SX - x0, p['y'] * SX
    rx, ry, rw, rh = REGION
    W, H = rw * UP, rh * UP
    frame = Image.open(os.path.join(work, 'frame30.png')).convert('RGB').crop((rx, ry, rx + rw, ry + rh)).resize((W, H), Image.LANCZOS)
    f = np.asarray(frame).astype(np.float32) / 255
    size = int(round(SPRITE * SCALE * UP))
    sprite = Image.open(os.path.join(work, 'brain-front', f'b{FRONT:03d}.png')).convert('RGB').resize((size, size), Image.LANCZOS)
    layer = Image.new('RGB', (W, H))
    layer.paste(sprite, (int(round((cx - rx) * UP - size / 2)), int(round((cy - ry) * UP - size / 2))))
    brain = np.asarray(layer).astype(np.float32) / 255
    glow = np.asarray(layer.filter(ImageFilter.GaussianBlur(26 * SX * UP))).astype(np.float32) / 255
    lum = f.mean(-1)
    mask = np.asarray(Image.fromarray((np.clip((.6 - lum) / .35, 0, 1) * 255).astype(np.uint8)).filter(
        ImageFilter.GaussianBlur(2 * SX * UP))).astype(np.float32)[..., None] / 255
    add = np.clip(brain * BRAIN_K + glow * GLOW_K, 0, 1) * mask
    out = 1 - (1 - f) * (1 - add)
    o8 = Image.fromarray((out * 255 + .5).astype(np.uint8))
    dst = os.path.join(OUT, 'first-ride-dive-brain.webp')
    o8.save(dst, quality=88, method=6)
    meta['dive'] = {'src': '/first-ride/first-ride-dive-brain.webp', 'frame': FRONT,
                    'x': rx / CROP, 'y': ry / CROP, 'w': rw / CROP, 'h': rh / CROP, 'px': [W, H]}
    json.dump(meta, open(meta_path, 'w'))
    print('ok', dst, W, H, os.path.getsize(dst))


if __name__ == '__main__':
    main(sys.argv[1])
