"""Sculpted, faceless full-body display mannequin for rule-04 ("one person per scooter").

Original procedural art: a signed-distance-field body (smooth-min of ellipsoids, tapered round cones and
rounded boxes), extracted with marching cubes, Taubin-smoothed and decimated. No third-party meshes.

Posed in place: standing upright on the floor beside the JET (kickstand side), weight on the right leg,
left hand resting on the scooter's near (left) grip with the fingers wrapped over the bar, right arm relaxed.

Usage (from the repo root):
  python3 scripts/first-ride/rules/mannequin.py            # writes mannequin.glb + mannequin.json next to this file
Frames: body-local = y up, facing +Z, the figure's left = +X, feet on y = 0, metres (height ~1.76 m).
mannequin.json gives the body's placement in the JET root frame (yaw only; the JET's lean is already folded
into the grip position below), so render.js can parent it to the scooter root.
"""
import json
import os
import sys
import time

import numpy as np
import trimesh
import fast_simplification
from skimage import measure

HERE = os.path.dirname(os.path.abspath(__file__))
H = 0.003  # voxel size (m)

# ---------------------------------------------------------------- JET grip (measured in render.js, scene 9 probe)
# left grip of the JET (the kickstand side, local -Z): rubber cylinder r = 0.023 around x = -0.180, y = 1.115,
# z in [-0.281, -0.175]. The scooter is leaned -3.6858 deg about its local X so the stand foot touches the floor.
LEAN = np.radians(-3.6858)
GRIP_UNLEANED = np.array([-0.180, 1.115, -0.226])
BAR_R = 0.023


def lean(v):
    c, s = np.cos(LEAN), np.sin(LEAN)
    return np.array([v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c])


GRIP_S = lean(GRIP_UNLEANED)
BAR_AXIS_S = lean(np.array([0.0, 0.0, 1.0]))

# ---------------------------------------------------------------- placement / pose parameters
P = {
    'yaw_deg': -62.0,              # body forward = scooter forward (-X) turned 28 deg towards the camera side (+Z)
    'grip_body': [0.215, None, 0.43],  # where the grip sits in body-local x/z (y comes from the scooter)
    'head_yaw_deg': 14.0,          # head turned a little further towards the camera
    'head_pitch_deg': 5.0,         # and slightly down
    'elbow_pole': [0.35, -1.0, -0.45],  # elbow points down/back, not out
}


def nrm(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v)


def rot(axis, ang):
    a = nrm(axis)
    K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(ang) * K + (1 - np.cos(ang)) * K @ K


def roty(ang):
    return rot([0, 1, 0], ang)


# ---------------------------------------------------------------- SDF primitives (numpy, p: (..., 3))
def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def sd_ellipsoid(p, c, r, R=None):
    q = p - c
    if R is not None:
        q = q @ R  # columns of R are the ellipsoid's local axes
    r = np.asarray(r, float)
    k0 = np.linalg.norm(q / r, axis=-1)
    k1 = np.linalg.norm(q / (r * r), axis=-1)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-9)


def sd_round_cone(p, a, b, r1, r2):
    """Exact SDF of a capsule whose radius tapers linearly from r1 (at a) to r2 (at b) (I. Quilez)."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    ba = b - a
    l2 = ba @ ba
    rr = r1 - r2
    a2 = l2 - rr * rr
    il2 = 1.0 / l2
    pa = p - a
    y = pa @ ba
    z = y - l2
    xv = pa * l2 - y[..., None] * ba
    x2 = np.einsum('...i,...i->...', xv, xv)
    y2 = y * y * l2
    z2 = z * z * l2
    k = np.sign(rr) * rr * rr * x2
    d1 = np.sqrt(x2 + z2) * il2 - r2
    d2 = np.sqrt(x2 + y2) * il2 - r1
    d3 = (np.sqrt(np.maximum(x2 * a2 * il2, 0)) + y * rr) * il2 - r1
    return np.where(np.sign(z) * a2 * z2 > k, d1, np.where(np.sign(y) * a2 * y2 < k, d2, d3))


def sd_round_box(p, c, half, r, R):
    q = np.abs((p - c) @ R) - (np.asarray(half, float) - r)
    return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(np.max(q, axis=-1), 0) - r


# ---------------------------------------------------------------- body description
PRIMS = []  # (fn, bbox_lo, bbox_hi, k)


def add(fn, lo, hi, k):
    PRIMS.append((fn, np.asarray(lo, float), np.asarray(hi, float), k))


def ell(c, r, k, R=None):
    c = np.asarray(c, float)
    e = max(r) + k + 0.01
    add(lambda p, c=c, r=r, R=R: sd_ellipsoid(p, c, r, R), c - e, c + e, k)


def cone(a, b, r1, r2, k):
    a, b = np.asarray(a, float), np.asarray(b, float)
    e = max(r1, r2) + k + 0.01
    add(lambda p, a=a, b=b: sd_round_cone(p, a, b, r1, r2), np.minimum(a, b) - e, np.maximum(a, b) + e, k)


def rbox(c, half, r, R, k):
    c = np.asarray(c, float)
    e = np.linalg.norm(half) + k + 0.01
    add(lambda p, c=c: sd_round_box(p, c, half, r, R), c - e, c + e, k)


def frame(d, n):
    """columns: w (width), d (length), n (thickness) for a hand/foot box"""
    d = nrm(d)
    n = nrm(n - d * (n @ d))
    w = np.cross(d, n)
    return np.stack([w, d, n], axis=1)


def ik(S, T, L1, L2, pole):
    S, T = np.asarray(S, float), np.asarray(T, float)
    v = T - S
    dist = min(np.linalg.norm(v), L1 + L2 - 1e-4)
    d = v / np.linalg.norm(v)
    a = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist)
    h = np.sqrt(max(L1 * L1 - a * a, 0))
    pp = nrm(np.asarray(pole, float) - d * (np.asarray(pole, float) @ d))
    return S + d * a + pp * h, S + d * dist


def build():
    yaw = np.radians(P['yaw_deg'])
    Ry = roty(yaw)            # body-local -> JET root
    Rinv = Ry.T
    # grip in body-local
    a_body = Rinv @ BAR_AXIS_S
    gb = P['grip_body']
    G = np.array([gb[0], GRIP_S[1], gb[2]])
    root = GRIP_S - Ry @ G
    root[1] = 0.0
    up = np.array([0.0, 1.0, 0.0])

    # ---------------- torso (slight contrapposto: weight on the right leg)
    k_t = 0.075
    ell([0, 1.300, -0.005], [0.158, 0.170, 0.106], k_t)          # rib cage
    ell([0, 1.330, -0.030], [0.168, 0.125, 0.082], k_t)          # upper back / lats
    ell([0, 1.392, 0.010], [0.145, 0.058, 0.072], 0.06)          # upper chest / clavicles
    for s in (1, -1):
        ell([0.070 * s, 1.322, 0.048], [0.068, 0.052, 0.040], 0.06)    # pectorals (soft)
        ell([0.058 * s, 1.305, -0.066], [0.072, 0.105, 0.038], 0.06)   # shoulder blades
    ell([0, 1.125, 0.002], [0.138, 0.150, 0.093], k_t)           # abdomen / waist
    ell([0.003, 0.965, 0.000], [0.152, 0.105, 0.100], k_t)       # pelvis
    for s in (1, -1):
        ell([0.068 * s, 0.905, -0.042], [0.076, 0.085, 0.066], 0.06)  # glutes
    # neck + trapezius
    cone([0, 1.445, -0.02], [0.0, 1.565, 0.004], 0.056, 0.046, 0.06)
    for s in (1, -1):
        cone([0.025 * s, 1.488, -0.028], [0.150 * s, 1.448, -0.016], 0.046, 0.042, 0.035)

    # ---------------- head (faceless: cranium, soft jaw, chin, a hint of brow and nose; no eyes, no mouth)
    pivot = np.array([0.0, 1.548, 0.005])
    Rh = roty(np.radians(P['head_yaw_deg'])) @ rot([1, 0, 0], np.radians(P['head_pitch_deg']))
    hp = lambda v: pivot + Rh @ (np.asarray(v, float) - pivot)
    ell(hp([0, 1.662, -0.008]), [0.079, 0.100, 0.096], 0.0, Rh)        # cranium
    ell(hp([0, 1.592, 0.014]), [0.058, 0.074, 0.070], 0.09, Rh)        # lower face / jaw (one smooth egg, no features)
    ell(hp([0, 1.540, 0.040]), [0.026, 0.022, 0.024], 0.06, Rh)        # chin

    # ---------------- arms
    SL = np.array([0.176, 1.424, -0.012])
    SR = np.array([-0.176, 1.424, -0.012])
    for S, s in ((SL, 1), (SR, -1)):
        ell(S + np.array([0.012 * s, -0.016, 0.0]), [0.050, 0.064, 0.054], 0.05)   # deltoid

    # left hand on the grip: hand frame around the bar
    a = nrm(a_body)
    fwd = nrm(np.array([0, 0, 1.0]) - a * a[2])                 # forward, perpendicular to the bar
    u = nrm(up - a * (up @ a) - fwd * (up @ fwd))
    tdir = a if (a @ np.array([-1.0, 0, 0])) > 0 else -a       # thumb side = towards the body midline
    around = lambda phi, r, s: G + r * (np.cos(np.radians(phi)) * u + np.sin(np.radians(phi)) * fwd) + tdir * s
    dpal = nrm(fwd - 0.28 * u)
    npal = nrm(np.cross(dpal, a))
    if npal @ u > 0:
        npal = -npal                                            # palm faces down, onto the bar
    Kmid = around(38, 0.037, 0.0)
    Pc = Kmid - dpal * 0.050 - npal * 0.002
    WL = Pc - dpal * 0.050 - npal * 0.004
    EL, WL = ik(SL, WL, 0.292, 0.262, P['elbow_pole'])
    cone(SL, EL, 0.047, 0.037, 0.03)
    ell(SL + (EL - SL) * 0.45 + np.array([0.0, 0, 0.006]), [0.043, 0.075, 0.043], 0.03, frame(EL - SL, [0, 0, 1]))  # biceps
    cone(EL, WL, 0.039, 0.025, 0.02)
    ell(EL + (WL - EL) * 0.28, [0.041, 0.07, 0.034], 0.03, frame(WL - EL, npal))                    # forearm muscle
    Rp = frame(dpal, npal)
    rbox(Pc, [0.040, 0.047, 0.0125], 0.011, Rp, 0.012)                       # palm
    ell(WL + dpal * 0.032 + tdir * 0.021 - npal * 0.004, [0.017, 0.028, 0.013], 0.012, frame(dpal, npal))  # thenar
    fingers = [  # (offset along bar towards the thumb, phi end, r0, r1)
        (0.027, 182, 0.0090, 0.0074),
        (0.009, 190, 0.0094, 0.0076),
        (-0.009, 184, 0.0090, 0.0073),
        (-0.026, 168, 0.0078, 0.0064),
    ]
    for s, phiE, r0, r1 in fingers:
        kn = around(40 if abs(s) < 0.02 else 46, 0.037, s)
        j1 = around(105, 0.0345, s * 0.97)
        j2 = around(150, 0.0335, s * 0.95)
        tip = around(phiE, 0.0335, s * 0.94)
        base = kn - dpal * 0.012
        cone(base, j1, r0 * 1.08, r0, 0.008)
        cone(j1, j2, r0, r1 * 1.05, 0.006)
        cone(j2, tip, r1 * 1.05, r1 * 0.92, 0.005)
    tb = WL + dpal * 0.024 + tdir * 0.030 - npal * 0.010
    t1 = around(240, 0.037, 0.040)
    t2 = around(188, 0.0345, 0.034)
    cone(tb, t1, 0.0135, 0.0112, 0.012)
    cone(t1, t2, 0.0112, 0.0088, 0.006)

    # right arm relaxed along the body, hand beside the thigh
    ER = SR + np.array([-0.032, -0.286, -0.034])
    WR = ER + np.array([0.012, -0.252, 0.030])
    cone(SR, ER, 0.047, 0.037, 0.03)
    ell(SR + (ER - SR) * 0.45 + np.array([0, 0, 0.008]), [0.043, 0.075, 0.042], 0.03, frame(ER - SR, [0, 0, 1]))
    cone(ER, WR, 0.039, 0.025, 0.02)
    ell(ER + (WR - ER) * 0.28, [0.041, 0.07, 0.034], 0.03, frame(WR - ER, [1, 0, 0]))
    dR = nrm(WR - ER + np.array([0.0, 0, 0.02]))
    nR = nrm(np.array([1.0, 0, 0.15]))          # palm faces the thigh
    RpR = frame(dR, nR)
    wR = RpR[:, 0]
    thR = wR if wR[2] > 0 else -wR             # thumb forward
    PcR = WR + dR * 0.050
    rbox(PcR, [0.039, 0.046, 0.0125], 0.011, RpR, 0.012)
    ell(WR + dR * 0.030 + thR * 0.021 + nR * 0.004, [0.017, 0.028, 0.013], 0.012, frame(dR, nR))
    for s, L1, L2, r0, r1, c1, c2 in [(0.027, 0.040, 0.038, 0.0088, 0.0072, 14, 26), (0.009, 0.044, 0.042, 0.0092, 0.0074, 16, 28),
                                      (-0.009, 0.041, 0.039, 0.0088, 0.0071, 20, 30), (-0.026, 0.033, 0.031, 0.0076, 0.0062, 24, 32)]:
        kn = WR + dR * (0.093 - (0.006 if s < -0.02 else 0)) + thR * s
        d1 = rot(wR, 0) @ dR
        d1 = nrm(dR * np.cos(np.radians(c1)) + nR * np.sin(np.radians(c1)))
        d2 = nrm(dR * np.cos(np.radians(c1 + c2)) + nR * np.sin(np.radians(c1 + c2)))
        j1 = kn + d1 * L1
        tip = j1 + d2 * L2
        cone(kn - dR * 0.012, j1, r0 * 1.08, r0, 0.008)
        cone(j1, tip, r0, r1 * 0.92, 0.006)
    tbR = WR + dR * 0.022 + thR * 0.028 + nR * 0.010
    t1R = tbR + nrm(dR * 0.55 + thR * 0.45 + nR * 0.45) * 0.045
    t2R = t1R + nrm(dR * 0.85 + thR * 0.1 + nR * 0.45) * 0.036
    cone(tbR, t1R, 0.0135, 0.0112, 0.012)
    cone(t1R, t2R, 0.0112, 0.0088, 0.006)

    # ---------------- legs (right = weight-bearing, left relaxed, knee slightly forward)
    legs = [  # hip, ankle, foot out-turn (deg, + = towards the figure's own side)
        (np.array([-0.087, 0.918, 0.0]), np.array([-0.098, 0.078, -0.018]), 9.0, -1),
        (np.array([0.087, 0.905, 0.0]), np.array([0.128, 0.078, 0.075]), 15.0, 1),
    ]
    for Hp, A, turn, s in legs:
        K, A = ik(Hp, A, 0.432, 0.420, [0, 0, 1])
        cone(Hp, K, 0.083, 0.050, 0.06)
        ell(Hp + (K - Hp) * 0.38 + np.array([0.004 * s, 0, 0.018]), [0.064, 0.15, 0.06], 0.035, frame(K - Hp, [0, 0, 1]))    # quads
        ell(Hp + (K - Hp) * 0.30 + np.array([-0.022 * s, 0, -0.004]), [0.052, 0.12, 0.055], 0.035, frame(K - Hp, [0, 0, 1]))  # inner thigh
        ell(K + np.array([0, 0.004, 0.010]), [0.043, 0.048, 0.043], 0.04)                                                    # knee
        cone(K, A, 0.049, 0.031, 0.035)
        ell(K + (A - K) * 0.30 + np.array([0.004 * s, 0, -0.022]), [0.046, 0.095, 0.042], 0.03, frame(A - K, [0, 0, 1]))     # calf
        ell(A, [0.034, 0.03, 0.032], 0.015)                                                                                  # ankle
        fd = roty(np.radians(turn * s)) @ np.array([0, 0, 1.0])
        Rf = frame(fd, [0, 1, 0])
        def foot(p, A=A, fd=fd, Rf=Rf):
            d = sd_ellipsoid(p, A + np.array([0, -0.045, 0]) + fd * 0.058, [0.042, 0.122, 0.036], Rf)
            d = smin(d, sd_ellipsoid(p, A + np.array([0, -0.040, 0]) - fd * 0.030, [0.031, 0.036, 0.042], Rf), 0.03)
            d = smin(d, sd_ellipsoid(p, A + np.array([0, -0.062, 0]) + fd * 0.150, [0.043, 0.048, 0.022], Rf), 0.03)
            return smax(d, -(p[..., 1] - 0.0), 0.006)
        add(foot, A - 0.2, A + 0.25, 0.025)

    # pose summary
    info = {
        'root': root.round(5).tolist(), 'yaw_deg': P['yaw_deg'],
        'grip_jet': GRIP_S.round(5).tolist(), 'grip_body': G.round(5).tolist(),
        'reach_shoulder_wrist': float(np.linalg.norm(WL - SL)), 'elbow_L': EL.round(4).tolist(), 'wrist_L': WL.round(4).tolist(),
        'feet_jet': [(Ry @ np.array([x, 0, z]) + root).round(3).tolist() for x, z in ((-0.098, -0.018), (0.128, 0.075))],
    }
    return info


def extract():
    lo = np.min([p[1] for p in PRIMS], axis=0)
    hi = np.max([p[2] for p in PRIMS], axis=0)
    lo[1] = -0.012
    xs = [np.arange(lo[i], hi[i] + H, H, dtype=np.float32) for i in range(3)]
    shape = tuple(len(x) for x in xs)
    print('grid', shape, f'{np.prod(shape) / 1e6:.1f}M voxels', file=sys.stderr)
    vol = np.full(shape, 1.0, np.float32)
    for fn, blo, bhi, k in PRIMS:
        idx = [slice(max(0, int(np.floor((blo[i] - lo[i]) / H))), min(shape[i], int(np.ceil((bhi[i] - lo[i]) / H)) + 1)) for i in range(3)]
        sub = np.stack(np.meshgrid(xs[0][idx[0]], xs[1][idx[1]], xs[2][idx[2]], indexing='ij'), -1).astype(np.float64)
        vol[tuple(idx)] = smin(vol[tuple(idx)].astype(np.float64), fn(sub), k).astype(np.float32)
    # flat soles: nothing below the floor
    vol = np.maximum(vol, -(xs[1][None, :, None] - 0.0))
    v, f, _, _ = measure.marching_cubes(vol, 0.0, spacing=(H, H, H))
    v += lo.astype(np.float32)
    m = trimesh.Trimesh(v, f[:, ::-1], process=True)
    parts = m.split(only_watertight=False)
    m = max(parts, key=lambda c: len(c.faces)) if len(parts) > 1 else m
    trimesh.smoothing.filter_taubin(m, lamb=0.5, nu=-0.53, iterations=24)
    print('faces', len(m.faces), file=sys.stderr)
    vs, fs = fast_simplification.simplify(m.vertices.astype(np.float32), m.faces.astype(np.int32), target_reduction=0.78, agg=5)
    m = trimesh.Trimesh(vs, fs, process=True)
    trimesh.smoothing.filter_taubin(m, lamb=0.5, nu=-0.53, iterations=10)
    print('faces (decimated)', len(m.faces), file=sys.stderr)
    return m


if __name__ == '__main__':
    t0 = time.time()
    info = build()
    print(json.dumps(info, indent=1), file=sys.stderr)
    m = extract()
    m.fix_normals()
    _ = m.vertex_normals
    out = os.path.join(HERE, 'mannequin.glb')
    m.export(out, include_normals=True)
    info['faces'] = int(len(m.faces))
    info['height'] = float(m.bounds[1][1])
    with open(os.path.join(HERE, 'mannequin.json'), 'w') as fh:
        json.dump(info, fh, indent=1)
    print(f'wrote {out} ({os.path.getsize(out)} B) in {time.time() - t0:.1f}s', file=sys.stderr)
