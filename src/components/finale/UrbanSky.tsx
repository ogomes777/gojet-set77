'use client';
import { useEffect, useRef } from 'react';
import { clamp, ramp, isReduced } from '@/experience/motion';

/** Céu urbano do final (substitui as nuvens da SkyFinale): horizonte de prédios em 3 planos que sobem em paralaxe e clareiam. */
const rnd = (i: number) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
function skyline(seed: number, n: number, hmin: number, hmax: number) {
  let x = 0, d = 'M0 400 ';
  for (let i = 0; i < n; i++) {
    const w = 18 + rnd(seed + i) * 46, h = hmin + rnd(seed + i * 3.3) * (hmax - hmin);
    d += `L${x.toFixed(0)} ${(400 - h).toFixed(0)} L${(x + w).toFixed(0)} ${(400 - h).toFixed(0)} `;
    if (rnd(seed + i * 7.7) > 0.82) d += `L${(x + w * 0.5).toFixed(0)} ${(400 - h - 26).toFixed(0)} L${(x + w * 0.52).toFixed(0)} ${(400 - h).toFixed(0)} `;
    x += w;
  }
  return d + `L${x.toFixed(0)} 400 Z`;
}
const LAYERS = [skyline(1, 60, 60, 190), skyline(9, 54, 30, 140), skyline(17, 46, 12, 80)];

export default function UrbanSky() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current, fin = el?.closest<HTMLElement>('.gj-finale-contact'); if (!el || !fin) return;
    let raf = 0;
    const draw = () => {
      raf = 0;
      const r = fin.getBoundingClientRect(), vh = innerHeight;
      const enter = clamp((vh - r.top) / vh), prog = clamp(-r.top / Math.max(1, r.height - vh));
      const red = isReduced();
      fin.style.setProperty('--sky-in', String(red ? 1 : ramp(enter, 0, 0.9)));
      fin.style.setProperty('--sky-prog', String(red ? 0.5 : prog));
      fin.style.setProperty('--sky-deep', String(red ? 1 : ramp(prog, 0.55, 0.85)));
    };
    const q = () => { if (!raf) raf = requestAnimationFrame(draw); };
    addEventListener('scroll', q, { passive: true }); addEventListener('resize', q); draw();
    return () => { cancelAnimationFrame(raf); removeEventListener('scroll', q); removeEventListener('resize', q); };
  }, []);
  return (
    <div ref={ref} className="gj-sky" aria-hidden="true">
      <div className="gj-sky__grad" />
      <div className="gj-sky__sun" />
      {LAYERS.map((d, i) => (
        <svg key={i} className={`gj-sky__city gj-sky__city--${i}`} viewBox="0 0 2200 400" preserveAspectRatio="xMidYMax slice"><path d={d} /></svg>
      ))}
      <div className="gj-sky__road"><i /></div>
    </div>
  );
}
