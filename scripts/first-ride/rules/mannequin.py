"""Refined, faceless full-body display mannequin for rule-04 ("one person per scooter").

Original procedural art: a signed-distance-field body (smooth-min of ellipsoids, tapered round cones and
rounded boxes) in fashion-mannequin proportions (~1.80 m, long legs, narrow waist, natural sloping shoulders,
slender arms, defined hands, smooth egg head without features), extracted with marching cubes on a 2.5 mm grid,
Taubin-smoothed and decimated. No third-party meshes.

Pose: leaning on the JET (kickstand side): the whole body tilts 9 deg towards the scooter from the standing right foot
(weight shifted onto the bar, right hip out, shoulders counter-tilted), left knee relaxed and bent, left hand resting on
the scooter's near (left) grip with the fingers wrapped over the bar, right arm hanging along the leaned torso with a gap
to the hip (fingers together, softly curled), head tilted with the lean and turned a little towards the camera.
The exported vertex normals are smoothed over ~1 cm (positions untouched) so the gloss reads clean.

Usage (from the repo root):
  python3 scripts/first-ride/rules/mannequin.py            # writes mannequin.glb + mannequin.json next to this file
Frames: body-local = y up, facing +Z, the figure's left = +X, feet on y = 0, metres.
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
H = 0.0025  # voxel size (m)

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
    'yaw_deg': -32.0,              # body forward = scooter forward (-X) turned 58 deg towards the camera side (+Z)
    'grip_body': [0.42, None, 0.27],  # where the grip sits in body-local x/z (y comes from the scooter)
    'lean_deg': float(os.environ.get('MQ_LEAN', 9.0)),              # the whole body leans towards the scooter, pivoting on the standing (right) foot
    'head_yaw_deg': -12.0,         # head turned a little towards the camera
    'head_pitch_deg': 6.0,         # and slightly down
    'head_roll_deg': float(os.environ.get('MQ_HROLL', -3.0)),
    'pelvis_roll_deg': -3.2,       # contrapposto: right hip (-X) up
    'chest_roll_deg': float(os.environ.get('MQ_CROLL', 2.6)),        # shoulders counter-tilted
    'elbow_pole': [0.3, -0.3, -1.0],  # elbow points back, a little out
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


def tf(pivot, R):
    pivot = np.asarray(pivot, float)
    return lambda v: pivot + R @ (np.asarray(v, float) - pivot)


def build():
    yaw = np.radians(P['yaw_deg'])
    Ry = roty(yaw)            # body-local -> JET root
    Rinv = Ry.T
    a_body = Rinv @ BAR_AXIS_S
    gb = P['grip_body']
    G = np.array([gb[0], GRIP_S[1], gb[2]])
    root = GRIP_S - Ry @ G
    root[1] = 0.0
    up = np.array([0.0, 1.0, 0.0])
    Z = np.array([0, 0, 1.0])

    RL = rot(Z, -np.radians(P['lean_deg']))
    lean = tf([-0.075, 0, 0], RL)
    Rp = RL @ rot(Z, np.radians(P['pelvis_roll_deg']))
    Rc = RL @ rot(Z, np.radians(P['chest_roll_deg']))
    pel0 = tf([0, 0.98, 0], rot(Z, np.radians(P['pelvis_roll_deg'])))
    che0 = tf([0, 1.12, 0], rot(Z, np.radians(P['chest_roll_deg'])))
    pel = lambda v: lean(pel0(v))
    che = lambda v: lean(che0(v))

    # ---------------- torso: few, broad, well-blended masses (no muscle lumps)
    ell(che([0, 1.34, 0.0]), [0.134, 0.165, 0.1], 0.07, Rc)              # rib cage (egg: wide at the top)
    ell(che([0, 1.415, -0.002]), [0.148, 0.07, 0.086], 0.06, Rc)         # upper chest / shoulder girdle
    ell(che([0, 1.37, -0.03]), [0.138, 0.12, 0.074], 0.06, Rc)           # back
    for s in (1, -1):
        ell(che([0.058 * s, 1.372, 0.042]), [0.056, 0.044, 0.05], 0.05, Rc)  # soft chest
    ell(lean([0, 1.17, 0.0]), [0.112, 0.11, 0.083], 0.08, RL)            # waist (narrow)
    ell(pel([0, 0.985, -0.004]), [0.13, 0.1, 0.092], 0.07, Rp)           # pelvis
    for s in (1, -1):
        ell(pel([0.062 * s, 0.935, -0.038]), [0.066, 0.078, 0.062], 0.05, Rp)  # glutes
    # neck + trapezius slope
    cone(che([0, 1.47, -0.018]), che([0.0, 1.585, 0.006]), 0.05, 0.041, 0.05)
    SL = che([0.165, 1.452, -0.012])
    SR = che([-0.165, 1.452, -0.012])
    for S, s in ((SL, 1), (SR, -1)):
        cone(che([0.03 * s, 1.5, -0.02]), S + RL @ np.array([-0.022 * s, 0.006, 0.0]), 0.038, 0.034, 0.05)  # trapezius -> shoulder
        ell(S + RL @ np.array([0.004 * s, -0.022, 0.0]), [0.038, 0.048, 0.042], 0.045, RL)                      # deltoid cap

    # ---------------- head: smooth egg, a soft jaw line, no features
    pivot = che([0.0, 1.585, 0.004])
    Rh = Rc @ roty(np.radians(P['head_yaw_deg'])) @ rot([1, 0, 0], np.radians(P['head_pitch_deg'])) @ rot(Z, np.radians(P['head_roll_deg']) - np.radians(P['chest_roll_deg']) + np.radians(P['lean_deg']) * 0.6)
    hp = lambda v: pivot + Rh @ (np.asarray(v, float) - np.array([0.0, 1.585, 0.004]))
    ell(hp([0, 1.708, -0.006]), [0.074, 0.098, 0.091], 0.0, Rh)          # cranium
    ell(hp([0, 1.645, 0.016]), [0.057, 0.072, 0.066], 0.07, Rh)          # face / jaw (one smooth egg)
    ell(hp([0, 1.598, 0.036]), [0.024, 0.02, 0.022], 0.045, Rh)          # chin

    # ---------------- left arm: hand resting on the grip (fingers over the bar, thumb under/inside)
    a = nrm(a_body)
    fwd = nrm(Z - a * a[2])
    u = nrm(up - a * (up @ a) - fwd * (up @ fwd))
    tdir = a if (a @ np.array([-1.0, 0, 0])) > 0 else -a       # thumb side = towards the body midline
    around = lambda phi, r, s: G + r * (np.cos(np.radians(phi)) * u + np.sin(np.radians(phi)) * fwd) + tdir * s
    # palm on top of the bar, slightly behind it (the hand comes from the body side)
    dpal = nrm(fwd - 0.15 * u)
    npal = nrm(np.cross(dpal, a))
    if npal @ u > 0:
        npal = -npal                                            # palm faces down, onto the bar
    Kmid = around(30, 0.036, 0.0)
    Pc = Kmid - dpal * 0.047 - npal * 0.002
    WL = Pc - dpal * 0.048 - npal * 0.004
    EL, WL = ik(SL, WL, 0.298, 0.262, P['elbow_pole'])
    cone(SL, EL, 0.044, 0.032, 0.03)
    ell(SL + (EL - SL) * 0.42, [0.038, 0.09, 0.038], 0.03, frame(EL - SL, Z))                           # upper arm volume
    cone(EL, WL, 0.034, 0.022, 0.02)
    ell(EL + (WL - EL) * 0.3, [0.036, 0.075, 0.03], 0.025, frame(WL - EL, npal))                       # forearm volume
    Rpal = frame(dpal, npal)
    rbox(Pc, [0.037, 0.045, 0.011], 0.010, Rpal, 0.012)                                                 # palm
    ell(WL + dpal * 0.03 + tdir * 0.02 - npal * 0.004, [0.016, 0.026, 0.012], 0.012, frame(dpal, npal))  # thenar
    fingers = [  # (offset along bar towards the thumb, phi end, r0, r1)
        (0.025, 178, 0.0082, 0.0066),
        (0.008, 186, 0.0086, 0.0068),
        (-0.009, 182, 0.0083, 0.0066),
        (-0.025, 166, 0.0072, 0.0058),
    ]
    for s, phiE, r0, r1 in fingers:
        kn = around(34 if abs(s) < 0.02 else 40, 0.036, s)
        j1 = around(100, 0.0335, s * 0.97)
        j2 = around(148, 0.0325, s * 0.95)
        tip = around(phiE, 0.0325, s * 0.94)
        base = kn - dpal * 0.012
        cone(base, j1, r0 * 1.06, r0, 0.007)
        cone(j1, j2, r0, r1 * 1.05, 0.005)
        cone(j2, tip, r1 * 1.05, r1 * 0.9, 0.004)
    tb = WL + dpal * 0.022 + tdir * 0.028 - npal * 0.010
    t1 = around(235, 0.036, 0.038)
    t2 = around(190, 0.0335, 0.032)
    cone(tb, t1, 0.0125, 0.0105, 0.011)
    cone(t1, t2, 0.0105, 0.0082, 0.005)

    # ---------------- right arm: hanging relaxed, a slight bend, hand beside the thigh, fingers softly curled
    # the arm follows the leaned torso (hangs along its side, a little away from it) so it never touches the hip
    abd = float(os.environ.get('MQ_ABD', 0.035))
    ER = SR + RL @ np.array([-0.036 - abd, -0.29, -0.035])
    WR = ER + RL @ np.array([-0.006 - abd * 0.5, -0.256, 0.03])
    cone(SR, ER, 0.044, 0.032, 0.03)
    ell(SR + (ER - SR) * 0.42, [0.038, 0.09, 0.038], 0.03, frame(ER - SR, Z))
    cone(ER, WR, 0.034, 0.022, 0.02)
    ell(ER + (WR - ER) * 0.3, [0.036, 0.075, 0.03], 0.025, frame(WR - ER, [1, 0, 0]))
    dR = nrm(WR - ER + np.array([0.0, 0, 0.015]))
    nR = nrm(np.array([1.0, 0, 0.15]))          # palm faces the thigh
    RpR = frame(dR, nR)
    wR = RpR[:, 0]
    thR = wR if wR[2] > 0 else -wR             # thumb forward
    PcR = WR + dR * 0.048
    rbox(PcR, [0.036, 0.044, 0.011], 0.010, RpR, 0.012)
    ell(WR + dR * 0.028 + thR * 0.02 + nR * 0.004, [0.016, 0.026, 0.012], 0.012, frame(dR, nR))
    for s, L1, L2, L3, r0, r1 in [(0.025, 0.038, 0.026, 0.02, 0.0082, 0.0064), (0.008, 0.042, 0.028, 0.022, 0.0086, 0.0066),
                                  (-0.009, 0.039, 0.026, 0.021, 0.0083, 0.0064), (-0.025, 0.031, 0.021, 0.018, 0.0072, 0.0056)]:
        s *= 0.86                                  # fingers together (display-mannequin hand)
        kn = WR + dR * (0.09 - (0.006 if s < -0.02 else 0)) + thR * s
        c1, c2, c3 = 8 + (0.025 - s) * 110, 16, 14  # softly curled, not clawed
        d1 = nrm(dR * np.cos(np.radians(c1)) + nR * np.sin(np.radians(c1)))
        d2 = nrm(dR * np.cos(np.radians(c1 + c2)) + nR * np.sin(np.radians(c1 + c2)))
        d3 = nrm(dR * np.cos(np.radians(c1 + c2 + c3)) + nR * np.sin(np.radians(c1 + c2 + c3)))
        j1 = kn + d1 * L1
        j2 = j1 + d2 * L2
        tip = j2 + d3 * L3
        cone(kn - dR * 0.012, j1, r0 * 1.06, r0, 0.007)
        cone(j1, j2, r0, r1 * 1.04, 0.005)
        cone(j2, tip, r1 * 1.04, r1 * 0.9, 0.004)
    tbR = WR + dR * 0.02 + thR * 0.026 + nR * 0.010
    t1R = tbR + nrm(dR * 0.6 + thR * 0.45 + nR * 0.4) * 0.042
    t2R = t1R + nrm(dR * 0.85 + thR * 0.05 + nR * 0.5) * 0.034
    cone(tbR, t1R, 0.0125, 0.0105, 0.011)
    cone(t1R, t2R, 0.0105, 0.0082, 0.005)

    # ---------------- legs (long): right = weight-bearing and straight, left relaxed with the knee softly forward
    HR = pel([-0.085, 0.93, 0.0])
    HL = pel([0.085, 0.93, 0.0])
    legs = [  # hip, ankle, knee pole, foot out-turn (deg, + = towards the figure's own side), side
        (HR, np.array([-0.08, 0.072, -0.012]), [0.0, 0.0, 1.0], 8.0, -1),
        (HL, np.array([float(os.environ.get('MQ_LAX', 0.13)), 0.08, float(os.environ.get('MQ_LAZ', 0.11))]), [0.2, 0.0, 1.0], 18.0, 1),
    ]
    feet = []
    for Hp, A, pole, turn, s in legs:
        K, A = ik(Hp, A, 0.445, 0.43, pole)
        cone(Hp, K, 0.074, 0.045, 0.05)
        ell(Hp + (K - Hp) * 0.4 + np.array([0.002 * s, 0, 0.01]), [0.058, 0.17, 0.058], 0.04, frame(K - Hp, Z))   # thigh volume
        ell(K + np.array([0, 0.0, 0.008]), [0.04, 0.046, 0.04], 0.035)                                             # knee
        cone(K, A, 0.045, 0.026, 0.03)
        ell(K + (A - K) * 0.3 + np.array([0.002 * s, 0, -0.018]), [0.043, 0.105, 0.04], 0.035, frame(A - K, Z))   # calf
        ell(A, [0.03, 0.028, 0.029], 0.015)                                                                        # ankle
        fd = roty(np.radians(turn * s)) @ Z
        Rf = frame(fd, [0, 1, 0])
        def foot(p, A=A, fd=fd, Rf=Rf):
            d = sd_ellipsoid(p, A + np.array([0, -0.046, 0]) + fd * 0.056, [0.037, 0.118, 0.033], Rf)
            d = smin(d, sd_ellipsoid(p, A + np.array([0, -0.04, 0]) - fd * 0.028, [0.029, 0.034, 0.04], Rf), 0.03)
            d = smin(d, sd_ellipsoid(p, A + np.array([0, -0.064, 0]) + fd * 0.148, [0.038, 0.045, 0.02], Rf), 0.03)
            return smax(d, -(p[..., 1] - 0.0), 0.006)
        add(foot, A - 0.2, A + 0.25, 0.025)
        feet.append(A)

    info = {
        'root': root.round(5).tolist(), 'yaw_deg': P['yaw_deg'],
        'grip_jet': GRIP_S.round(5).tolist(), 'grip_body': G.round(5).tolist(),
        'reach_shoulder_wrist': float(np.linalg.norm(WL - SL)), 'elbow_L': EL.round(4).tolist(), 'wrist_L': WL.round(4).tolist(),
        'feet_jet': [(Ry @ np.array([f[0], 0, f[2]]) + root).round(3).tolist() for f in feet],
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
    trimesh.smoothing.filter_taubin(m, lamb=0.5, nu=-0.53, iterations=30)
    print('faces', len(m.faces), file=sys.stderr)
    vs, fs = fast_simplification.simplify(m.vertices.astype(np.float32), m.faces.astype(np.int32), target_reduction=0.78, agg=5)
    # no smoothing after the decimation: on the irregular decimated topology Taubin steps can shoot single
    # vertices out into spikes; the surface was already smoothed at full resolution
    m = trimesh.Trimesh(vs, fs, process=True)
    print('faces (decimated)', len(m.faces), file=sys.stderr)
    return m


def smooth_normals(m, iterations=4):
    """Average vertex normals over their 1-ring a few times (~1 cm): positions (and so the silhouette) stay exactly as
    meshed, but the glossy highlights run clean instead of following tiny marching-cubes ripples."""
    n = np.asarray(m.vertex_normals, np.float64).copy()
    e = m.edges_unique
    for _ in range(iterations):
        acc = n.copy()
        np.add.at(acc, e[:, 0], n[e[:, 1]])
        np.add.at(acc, e[:, 1], n[e[:, 0]])
        n = acc / np.linalg.norm(acc, axis=1, keepdims=True)
    return n


if __name__ == '__main__':
    t0 = time.time()
    info = build()
    print(json.dumps(info, indent=1), file=sys.stderr)
    m = extract()
    # consistent winding, outward-facing (the decimated mesh is not always watertight, so trimesh's
    # fix_normals() can pick the wrong global orientation: decide it from the signed volume instead)
    trimesh.repair.fix_winding(m)
    if m.volume < 0:
        m.invert()
    vn = smooth_normals(m)
    out = os.path.join(HERE, 'mannequin.glb')
    g = trimesh.Trimesh(m.vertices, m.faces, vertex_normals=vn, process=False)
    g.export(out, include_normals=True)
    info['faces'] = int(len(m.faces))
    info['height'] = float(m.bounds[1][1])
    with open(os.path.join(HERE, 'mannequin.json'), 'w') as fh:
        json.dump(info, fh, indent=1)
    print(f'wrote {out} ({os.path.getsize(out)} B) in {time.time() - t0:.1f}s', file=sys.stderr)
