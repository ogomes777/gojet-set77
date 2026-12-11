'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useM, fmt } from '@/i18n';
import { clamp, mix, ramp, isReduced, allowWebGL } from '@/experience/motion';
import { rig } from '@/experience/scooter/rig';
import { applyPoseToImage, type Pose } from '@/experience/scooter/pose';
import { NUMBERS } from '@/content/jet';

/**
 * Hero GOJET — engine SimFlyHero adaptada (mesmas faixas de progresso). DIFERENÇA central do V8: o vídeo NUNCA é
 * amarrado ao scroll (autoplay, mudo, loop, playsInline). O scroll controla só marca, patinete, cópias e a ponte urbana.
 * Camadas: vídeo < texto sólido GO/JET < patinete (3D ou fallback) < contorno com máscara local que segue o patinete.
 */
export default function GoJetHero() {
  const m = useM();
  const root = useRef<HTMLDivElement>(null), video = useRef<HTMLVideoElement>(null), rigHost = useRef<HTMLDivElement>(null), sprite = useRef<HTMLImageElement>(null);
  const trails = useRef<HTMLDivElement>(null), copies = useRef<HTMLDivElement>(null), bar = useRef<HTMLSpanElement>(null), bridge = useRef<HTMLDivElement>(null);
  const pose = useRef<Pose | null>(null);
  const [mounted, setMounted] = useState(false);
  const [use3d, setUse3d] = useState(false);
  useEffect(() => setMounted(true), []);

  // vídeo: fonte por viewport/economia de dados; pausa fora da tela; respeita movimento reduzido (fica no pôster)
  useEffect(() => {
    const v = video.current; if (!v) return;
    // 720p em telas pequenas/economia de dados; 1080p no desktop; a variante UHD web (hero-2160, comprimida do master 4K,
    // NÃO é master nem "4K nativo") só em telas muito densas com rede rápida — nunca no first paint (o pôster vem antes).
    const nc = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string; downlink?: number } }).connection;
    const small = Math.min(innerWidth, innerHeight) < 700 || innerWidth < 900 || !!nc?.saveData;
    const uhd = !small && innerWidth * (devicePixelRatio || 1) >= 3200 && nc?.effectiveType === '4g' && (nc.downlink ?? 0) >= 20;
    v.src = small ? '/media/hero-720.mp4' : uhd ? '/media/hero-2160.mp4' : '/media/hero-1080.mp4';
    v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true;
    // autoplay só fora do movimento reduzido (respeita a preferência do sistema e o modo escolhido no menu)
    v.autoplay = !isReduced(); if (isReduced()) v.preload = 'none';
    const play = () => { if (isReduced()) return; void v.play().catch(() => { root.current?.setAttribute('data-autoplay', 'blocked'); }); };
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) play(); else v.pause(); }, { threshold: 0.01 });
    io.observe(v);
    const onErr = () => root.current?.setAttribute('data-video-error', 'true');
    v.addEventListener('error', onErr);
    const onVis = () => { if (document.hidden) v.pause(); else play(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { io.disconnect(); v.removeEventListener('error', onErr); document.removeEventListener('visibilitychange', onVis); };
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const el = root.current, section = el?.closest('section'), next = document.getElementById('portal');
    if (!el || !section || !next) return;
    const d = document.documentElement;
    let raf = 0, disposed = false;
    const want3d = allowWebGL();
    let unregister = () => {};
    if (want3d && rigHost.current) {
      unregister = rig.register(rigHost.current, () => pose.current, 10);
      void rig.load().then((ok) => { if (!disposed) setUse3d(ok); });
    }
    const draw = () => {
      raf = 0;
      const reduced = isReduced();
      const r = section.getBoundingClientRect(), n = next.getBoundingClientRect(), h = el.offsetHeight || innerHeight, W = el.clientWidth || innerWidth;
      const span = Math.max(1, section.offsetHeight - h);
      const p = reduced ? 0 : clamp(-r.top / span);
      if (r.top <= 1 && r.bottom > 1) d.dataset.gjZone = 'hero'; else if (d.dataset.gjZone === 'hero') delete d.dataset.gjZone;
      const reveal = ramp(p, 0.012, 0.065), join = ramp(p, 0.06, 0.146), burst = ramp(p, 0.17, 0.245), vanish = ramp(p, 0.23, 0.28);
      const spread = W < 700 ? 15 : 22;
      const cross = ramp(p, 0.135, 0.237);
      const scooterW = Math.max(118, Math.min(W * (W < 700 ? 0.34 : 0.17), 300));
      const x = mix(-scooterW * 0.8, W + scooterW * 0.8, cross);
      const title = el.querySelector<HTMLElement>('.gj-title');
      const tb = title?.getBoundingClientRect();
      const y = tb ? tb.top + tb.height * 0.56 - el.getBoundingClientRect().top : h * 0.78;
      const values: Record<string, string> = {
        '--go-x': `${-(1 - join) * spread - burst * 29}vw`, '--jet-x': `${(1 - join) * spread + burst * 29}vw`,
        '--title-y': `${(1 - reveal) * 35 - burst * 15}px`, '--title-alpha': String(reveal * (1 - burst)), '--split-angle': `${burst * 4}deg`,
        '--outline-alpha': String(ramp(p, 0.135, 0.15) * (1 - ramp(p, 0.226, 0.245))),
        '--jet-glint': String(ramp(p, 0.112, 0.143) * (1 - ramp(p, 0.175, 0.208))), '--jet-sweep': `${mix(135, -35, ramp(p, 0.12, 0.205))}%`,
        '--mask-x': `${x}px`, '--mask-w': `${scooterW * 0.75}px`,
      };
      Object.entries(values).forEach(([k, v]) => el.style.setProperty(k, v));
      const alpha = reduced ? 0 : ramp(p, 0.135, 0.15) * (1 - vanish);
      pose.current = alpha > 0.001 ? { x, y, width: scooterW, heading: 0, pitch: 68, distance: x + scooterW, stand: 0, light: 0.35, opacity: alpha } : null;
      if (!want3d || rig.failed) applyPoseToImage(sprite.current, pose.current); else rig.kick();
      if (trails.current) {
        const tr = trails.current;
        tr.style.opacity = String(alpha * 0.9);
        tr.style.setProperty('--trail-y', `${y + scooterW * 0.16}px`);
        tr.style.setProperty('--trail-end', `${Math.max(0, x - scooterW * 0.42)}px`);
      }
      const bands = [[0.253, 0.309, 0.407, 0.465], [0.47, 0.523, 0.645, 0.7], [0.715, 0.765, 0.872, 0.925]];
      Array.from(copies.current?.children ?? []).forEach((node, i) => {
        const [a, b, c, dd] = bands[i], entry = ramp(p, a, b), exit = ramp(p, c, dd), item = node as HTMLElement;
        item.style.opacity = String(entry * (1 - exit));
        item.style.transform = `translate3d(0,${(1 - entry) * 28 - exit * 18}px,0)`;
        item.style.setProperty('--copy-sweep', `${mix(145, -45, ramp(p, b, c))}%`);
        item.style.setProperty('--copy-glint', String(ramp(p, b, b + 0.015) * (1 - ramp(p, c - 0.015, c + 0.015))));
      });
      // Ponte óptica urbana: placa fixa e OPACA na costura entre capítulos (sem nuvens): a cidade do filme
      // aproxima, desfoca e clareia até o papel do capítulo seguinte, que já está montado por baixo.
      const tail = ramp(p, 0.865, 0.975), crossing = clamp(1 - n.top / h), after = clamp(-n.top / Math.max(1, next.offsetHeight));
      const crossingActive = n.top <= h && n.bottom > 0;
      const clearing = Math.max(ramp(crossing, 0.32, 0.82), ramp(after, 0, 0.02));
      const opacity = reduced ? 0 : crossingActive ? 1 - clearing : r.bottom > 0 ? tail : 0;
      const whiten = crossingActive ? mix(0.18, 0.92, ramp(crossing, 0, 0.7)) : 0.18 * tail;
      if (bridge.current) {
        const b = bridge.current;
        b.style.opacity = String(opacity); b.style.visibility = opacity > 0.002 ? 'visible' : 'hidden';
        b.style.setProperty('--mist', String(whiten));
        b.style.setProperty('--city-y', `${mix(4, -10, crossingActive ? crossing : tail * 0.22)}%`);
        b.style.setProperty('--city-zoom', String(mix(1.08, 1.5, crossingActive ? crossing : tail * 0.2)));
        b.style.setProperty('--city-blur', `${mix(2, 18, crossingActive ? crossing : tail * 0.3)}px`);
      }
      if (bar.current) { bar.current.style.transform = `scaleX(${p})`; (bar.current.parentElement!.parentElement as HTMLElement).style.opacity = String(1 - ramp(p, 0.9, 0.98)); }
    };
    const queue = () => { if (!disposed && !raf) raf = requestAnimationFrame(draw); };
    addEventListener('scroll', queue, { passive: true }); addEventListener('resize', queue);
    const mq = matchMedia('(prefers-reduced-motion: reduce)'); mq.addEventListener('change', queue);
    addEventListener('gojet:rig', queue);
    queue();
    return () => {
      disposed = true; cancelAnimationFrame(raf); unregister();
      removeEventListener('scroll', queue); removeEventListener('resize', queue); mq.removeEventListener('change', queue); removeEventListener('gojet:rig', queue);
      if (d.dataset.gjZone === 'hero') delete d.dataset.gjZone;
    };
  }, [mounted]);

  return (
    <div ref={root} className="gj-film" data-rig={use3d ? '3d' : '2d'}>
      <video ref={video} poster="/media/hero-poster.webp" muted loop playsInline preload="metadata" aria-label={m.hero.film} />
      <div className="gj-film__shade" aria-hidden="true" />
      <h1 id="hero-title" data-focus-target className="gj-title" aria-label="GOJET"><span>GO</span><span data-text="JET">JET</span></h1>
      <div ref={trails} className="gj-film__trails" aria-hidden="true"><i /><i /></div>
      <div ref={rigHost} className="gj-film__rig" aria-hidden="true">
        {!use3d && <img ref={sprite} className="gj-sprite" src="/product/jet-top-68.webp" alt="" decoding="async" />}
      </div>
      <div className="gj-title gj-title--outline" aria-hidden="true"><span>GO</span><span>JET</span></div>
      <div className="gj-copies" ref={copies}>
        <p>{m.hero.c1a}<br /><em data-text={m.hero.c1b}>{m.hero.c1b}</em></p>
        <p>{m.hero.c2a}<br /><em data-text={m.hero.c2b}>{m.hero.c2b}</em></p>
        <p>{fmt(m.hero.c3a, { n: NUMBERS.cities })}<br /><em data-text={m.hero.c3b}>{m.hero.c3b}</em></p>
      </div>
      <div className="gj-cue" aria-hidden="true"><i><b ref={bar} /></i></div>
      {mounted && createPortal(<div ref={bridge} className="gj-bridge" aria-hidden="true"><div className="gj-bridge__city" /><div className="gj-bridge__mist" /></div>, document.body)}
    </div>
  );
}
