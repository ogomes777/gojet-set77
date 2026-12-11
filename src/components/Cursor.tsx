'use client';
import { useEffect } from 'react';
/** Luz de card e magnetismo de botão (portados de SimFly Cursor.tsx) — sem cursor sintético, sem ícone de avião. */
export default function Cursor() {
  useEffect(() => {
    let mag: HTMLElement | null = null;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const t = e.target instanceof Element ? e.target : null;
      const card = t?.closest<HTMLElement>('.gj-card');
      if (card) { const b = card.getBoundingClientRect(); if (b.width) { card.style.setProperty('--gx', `${(((e.clientX - b.left) / b.width) * 100).toFixed(0)}%`); card.style.setProperty('--gy', `${(((e.clientY - b.top) / b.height) * 100).toFixed(0)}%`); } }
      const m = t?.closest<HTMLElement>('.gj-btn') ?? null;
      if (mag && mag !== m) { mag.style.translate = ''; mag = null; }
      if (m) { const b = m.getBoundingClientRect(); m.style.translate = `${((e.clientX - b.left - b.width / 2) * 0.16).toFixed(1)}px ${((e.clientY - b.top - b.height / 2) * 0.24).toFixed(1)}px`; mag = m; }
    };
    const reset = () => { if (mag) { mag.style.translate = ''; mag = null; } };
    addEventListener('pointermove', move, { passive: true }); addEventListener('blur', reset);
    return () => { removeEventListener('pointermove', move); removeEventListener('blur', reset); reset(); };
  }, []);
  return null;
}
