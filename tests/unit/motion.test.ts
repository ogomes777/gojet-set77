import { describe, expect, it } from 'vitest';
import { ramp, mix, clamp } from '@/experience/motion';
import { hermite, JOURNEY_KEYS, groundYaw } from '@/experience/scooter/pose';

describe('timing determinístico (scroll reversível)', () => {
  it('ramp é smoothstep limitado', () => {
    expect(ramp(-1, 0, 1)).toBe(0); expect(ramp(2, 0, 1)).toBe(1); expect(ramp(0.5, 0, 1)).toBe(0.5);
    expect(mix(10, 20, 0.25)).toBe(12.5); expect(clamp(3)).toBe(1);
  });
  it('Hermite da jornada é monotônico, contínuo e passa pelos keyframes', () => {
    let prev = -1;
    for (let p = 0; p <= 1.0001; p += 0.001) { const v = hermite(JOURNEY_KEYS, p); expect(v).toBeGreaterThanOrEqual(prev - 1e-9); expect(Math.abs(v - Math.max(prev, 0))).toBeLessThan(0.01); prev = v; }
    for (const [a, x] of JOURNEY_KEYS) expect(hermite(JOURNEY_KEYS, a)).toBeCloseTo(x, 6);
    expect(hermite(JOURNEY_KEYS, 0.5)).toBe(hermite(JOURNEY_KEYS, 0.5));
  });
  it('yaw de chão aponta a frente do modelo (−x) para a direção de tela pedida', () => {
    // vista de cima: heading 0 (direita) → yaw π (frente −x girada para +x)
    expect(groundYaw(0, 90)).toBeCloseTo(Math.PI, 6);
    expect(Math.cos(groundYaw(Math.PI, 90))).toBeCloseTo(1, 6);
  });
});
