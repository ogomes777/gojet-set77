'use client';
import { useEffect } from 'react';
import { ui } from '@/experience/motion';

/**
 * Microrreação tipográfica (portada de SimFly TextReact.tsx). Desktop: palavras perto do cursor se erguem e esquentam
 * para o azul JET. Toque: um toque no título dispara uma onda. Atua no invólucro `.w` (sem conflito com o `.wi`).
 */
export default function TextReact() {
  const motion = ui.useStore((s) => s.motion);
  useEffect(() => {
    if (motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const SEL = 'h2 .w, .gj-react .w';
    const fine = matchMedia('(pointer: fine)').matches;
    let x = -1e4, y = -1e4, raf = 0;
    const active = new Set<HTMLElement>();
    const tint = (el: HTMLElement) => (el.closest('[data-dark]') ? '#9fd2ff' : 'var(--gj-blue)');
    const tick = () => {
      raf = 0;
      const vh = innerHeight;
      document.querySelectorAll<HTMLElement>(SEL).forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh) return;
        const dx = r.left + r.width / 2 - x, dy = r.top + r.height / 2 - y;
        const k = Math.max(0, 1 - Math.hypot(dx, dy * 1.4) / 150);
        if (k > 0.01) {
          el.style.transform = `translate3d(${(-dx * 0.02 * k).toFixed(2)}px, ${(-k * 7).toFixed(2)}px, 0) rotateX(${(k * 14).toFixed(1)}deg)`;
          el.style.color = k > 0.35 ? tint(el) : '';
          active.add(el);
        } else if (active.has(el)) { el.style.transform = ''; el.style.color = ''; active.delete(el); }
      });
    };
    const onMove = (e: PointerEvent) => { if (e.pointerType !== 'mouse') return; x = e.clientX; y = e.clientY; if (!raf) raf = requestAnimationFrame(tick); };
    const onScroll = () => { if (fine && !raf) raf = requestAnimationFrame(tick); };
    const onTap = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') return;
      const host = (e.target as HTMLElement)?.closest?.('h2, .gj-react');
      if (!host) return;
      host.querySelectorAll<HTMLElement>('.w').forEach((el, i) => {
        el.animate([{ transform: 'translateY(0) rotateX(0)' }, { transform: 'translateY(-9px) rotateX(22deg)', color: tint(el), offset: 0.4 }, { transform: 'translateY(0) rotateX(0)' }], { duration: 820, delay: i * 55, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
      });
    };
    if (fine) { addEventListener('pointermove', onMove, { passive: true }); addEventListener('scroll', onScroll, { passive: true }); }
    addEventListener('pointerdown', onTap, { passive: true });
    return () => { removeEventListener('pointermove', onMove); removeEventListener('scroll', onScroll); removeEventListener('pointerdown', onTap); cancelAnimationFrame(raf); active.forEach((el) => { el.style.transform = ''; el.style.color = ''; }); };
  }, [motion]);
  return null;
}
