"""Gera o cérebro procedural em alta resolução (GLB intermediário, fora do bundle) usado pelo render quadro a quadro
do cérebro de vidro luminoso (scripts/first-ride/build_media.py).

Arte original: campo de distância assinada (SDF) — dois hemisférios, fissura longitudinal, giros/sulcos por gyroid com
distorção de domínio, cerebelo e tronco — extraído por marching cubes e suavizado. Nenhuma malha de terceiros.

Uso:  python3 scripts/first-ride/build_brain.py /tmp/brain-hi.glb
Eixos: y para cima, z para a frente (lobo frontal em +z), x lateral; mesma escala de cabeça ≈ 1 unidade.
"""
import sys
import numpy as np
import trimesh
from skimage import measure


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def ellipsoid(p, c, r):
    q = (p - np.array(c)) / np.array(r)
    k0 = np.linalg.norm(q, axis=-1)
    k1 = np.linalg.norm(q / np.array(r), axis=-1)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-6)


def capsule(p, a, b, r):
    a, b = np.array(a), np.array(b)
    pa, ba = p - a, b - a
    h = np.clip((pa @ ba) / (ba @ ba), 0, 1)
    return np.linalg.norm(pa - h[..., None] * ba, axis=-1) - r


def brain_sdf(p):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    hemi = np.minimum(ellipsoid(p, (-.122, .705, -.03), (.145, .165, .27)),
                      ellipsoid(p, (.122, .705, -.03), (.145, .165, .27)))
    hemi = smin(hemi, ellipsoid(p, (0, .66, -.03), (.205, .14, .245)), .05)
    hemi = smax(hemi, -(np.abs(x) - .011), .02)                            # fissura longitudinal
    wx = x + .022 * np.sin(17 * y + 1.3) + .012 * np.sin(29 * z + .4)          # distorção de domínio: sulcos sinuosos
    wy = y + .022 * np.sin(19 * z + 2.2) + .012 * np.sin(31 * x + 1.1)
    wz = z + .022 * np.sin(15 * x + .7) + .012 * np.sin(27 * y + 2.6)
    a = 58.0
    g = np.sin(a * wx) * np.cos(a * wy) + np.sin(a * wy) * np.cos(a * wz) + np.sin(a * wz) * np.cos(a * wx)
    hemi = hemi + .014 * np.exp(-(g / .32) ** 2) - .004                    # sulcos estreitos e profundos entre giros
    cereb = ellipsoid(p, (0, .545, -.215), (.165, .08, .105))
    cereb = cereb + .003 * np.sin(150 * y + 6 * np.sin(23 * x))                                  # folhas do cerebelo
    d = smin(hemi, cereb, .03)
    d = smin(d, capsule(p, (0, .58, -.11), (0, .44, -.10), .036), .04)      # tronco encefálico curto
    return d


def extract(fn, lo, hi, h):
    xs = [np.arange(lo[i], hi[i] + h, h) for i in range(3)]
    grid = np.stack(np.meshgrid(*xs, indexing='ij'), -1).astype(np.float32)
    vol = np.empty(grid.shape[:3], np.float32)
    for i in range(grid.shape[0]):                       # fatia por fatia para economizar memória
        vol[i] = fn(grid[i])
    v, f, _, _ = measure.marching_cubes(vol, 0.0, spacing=(h, h, h))
    v += np.array(lo, np.float32)
    m = trimesh.Trimesh(v, f[:, ::-1], process=True)
    trimesh.smoothing.filter_taubin(m, lamb=.5, nu=-.53, iterations=12)
    return m


def brain_hi(out):
    """Cérebro em alta resolução (sem decimação), usado apenas para o render offline do sprite luminoso."""
    m = extract(brain_sdf, (-.30, .36, -.36), (.30, .92, .30), .0032)
    parts = m.split(only_watertight=False)
    m = trimesh.util.concatenate([c for c in parts if len(c.faces) > 2000])   # remove fragmentos soltos
    m.export(out)
    print('brain hi faces', len(m.faces))


if __name__ == '__main__':
    brain_hi(sys.argv[1])
