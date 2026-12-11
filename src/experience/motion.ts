'use client';
import { createStore } from './store';

export type MotionMode = 'cinematic' | 'lite' | 'reduced';
/** Estado de UI discreto. O progresso contínuo NUNCA passa por aqui (é escrito direto no DOM por rAF). */
export const ui = createStore<{ motion: MotionMode; webgl: boolean; activeSection: string }>({ motion: 'cinematic', webgl: true, activeSection: 'top' });

export const MOTION_KEY = 'gojet:motion';
export function writeMotionPreference(m: MotionMode) { try { localStorage.setItem(MOTION_KEY, m); } catch { /* noop */ } }
export function readMotion(): MotionMode {
  const m = document.documentElement.dataset.motion;
  return m === 'lite' || m === 'reduced' ? m : 'cinematic';
}
/** Movimento reduzido efetivo: preferência do sistema OU modo escolhido no menu. */
export const isReduced = () => document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;
/** WebGL só no modo cinematográfico e com suporte real. */
export const allowWebGL = () => document.documentElement.dataset.motion === 'cinematic' && document.documentElement.dataset.webgl !== '0';

export const clamp = (x: number) => Math.max(0, Math.min(1, x));
/** smoothstep — `ramp` da SimFly. */
export const ramp = (x: number, a: number, b: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
