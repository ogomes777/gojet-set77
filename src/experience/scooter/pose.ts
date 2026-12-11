/**
 * Pose do patinete em coordenadas de tela do host (px CSS). Um único contrato para o 3D (rig.ts) e para o fallback 2D.
 * heading: direção de deslocamento na tela (rad, 0 = para a direita, y para baixo). pitch: elevação da câmera (90° = vista de cima).
 * distance: distância percorrida em px de tela — as rodas giram exatamente distance/raio (sem patinar).
 */
export interface Pose {
  x: number; y: number; width: number;
  heading?: number; pitch?: number;
  /** yaw direto do modelo (rad) — usado na inspeção do produto; ignora heading. */
  yaw?: number;
  distance?: number;
  light?: number; stand?: number; opacity?: number;
  /** inclinação lateral (rad) em curvas. */
  bank?: number;
  /** Isolated front wheel macro, using the same GLB and renderer. width = wheel diameter in CSS pixels. */
  part?: 'front-wheel'; wheelAngle?: number;
}

const DEG = Math.PI / 180;
/** yaw de chão que projeta o “para frente” do modelo na direção de tela `heading` sob a elevação `pitch`. */
export function groundYaw(heading: number, pitchDeg: number) {
  const s = Math.max(0.25, Math.sin(pitchDeg * DEG));
  return Math.PI - Math.atan2(Math.sin(heading) / s, Math.cos(heading));
}

/** Monotone cubic Hermite (portado da SimFly): velocidade contínua, sem parada em keyframe interno. */
export function hermite(keys: number[][], p: number) {
  if (p <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [a, x, dx] = keys[i - 1], [b, y, dy] = keys[i];
    if (p <= b) {
      const t = (p - a) / (b - a), t2 = t * t, t3 = t2 * t, h = b - a;
      return Math.max(0, Math.min(1, (2 * t3 - 3 * t2 + 1) * x + (t3 - 2 * t2 + t) * h * dx + (-2 * t3 + 3 * t2) * y + (t3 - t2) * h * dy));
    }
  }
  return keys[keys.length - 1][1];
}
export const JOURNEY_KEYS = [[0.13, 0, 0], [0.43, 0.23, 1.08], [0.68, 0.53, 1.45], [0.84, 0.86, 1.75], [0.94, 0.96, 0.8], [1, 1, 0.55]];

/** Fallback 2D: aplica a pose a uma imagem de vista superior (asset 68°, frente para a direita). */
export function applyPoseToImage(img: HTMLElement | null, pose: Pose | null) {
  if (!img) return;
  if (!pose || (pose.opacity ?? 1) <= 0.001) { img.style.opacity = '0'; return; }
  const deg = ((pose.heading ?? 0) * 180) / Math.PI;
  const flip = Math.cos(pose.heading ?? 0) < 0 ? -1 : 1; // nunca de cabeça para baixo
  img.style.opacity = String(pose.opacity ?? 1);
  img.style.width = `${pose.width}px`;
  img.style.transform = `translate3d(${pose.x}px, ${pose.y}px, 0) translate(-50%, -50%) rotate(${flip < 0 ? deg - 180 : deg}deg) scaleX(${flip})`;
}
