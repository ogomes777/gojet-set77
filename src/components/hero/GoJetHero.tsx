'use client';
import { useEffect, useRef, useState } from 'react';
import { useM, useLang } from '@/i18n';
import { unlockHero, syncHeroGate } from '../navigation';
import { clamp, mix, ramp, isReduced, allowWebGL } from '@/experience/motion';
import { rig } from '@/experience/scooter/rig';
import { applyPoseToImage, type Pose } from '@/experience/scooter/pose';


/**
 * Hero GOJET — engine SimFlyHero adaptada (mesmas faixas de progresso). DIFERENÇA central do V8: o vídeo NUNCA é
 * amarrado ao scroll (autoplay, mudo, loop, playsInline). O scroll controla só a marca e o patinete até o portão.
 * Camadas: vídeo < texto sólido GO/JET < patinete (3D ou fallback) < contorno com máscara local que segue o patinete.
 */
export default function GoJetHero() {
  const m = useM(), lang = useLang();
  const [ready, setReady] = useState(false);
  const [hint, setHint] = useState(false);
  // Decorative instruction only: repeat while the visitor is waiting, never dispatch input.
  useEffect(() => {
    if (!ready) { setHint(false); return; }
    let interval = 0, timeout = 0;
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const clear = () => { window.clearInterval(interval); window.clearTimeout(timeout); interval = timeout = 0; setHint(false); };
    const allowed = () => !document.hidden && !isReduced() && document.documentElement.dataset.gjHeroUnlocked !== 'true';
    const show = () => {
      if (!allowed() || document.querySelector('dialog.sfm[open]')) { setHint(false); return; }
      window.clearTimeout(timeout);
      setHint(true);
      timeout = window.setTimeout(() => setHint(false), 2200);
    };
    const restart = () => { clear(); if (allowed()) { show(); interval = window.setInterval(show, 7000); } };
    restart();
    window.addEventListener('gojet:hero-unlocked', clear);
    document.addEventListener('visibilitychange', restart);
    mq.addEventListener('change', restart);
    return () => {
      window.clearInterval(interval); window.clearTimeout(timeout);
      window.removeEventListener('gojet:hero-unlocked', clear);
      document.removeEventListener('visibilitychange', restart);
      mq.removeEventListener('change', restart);
    };
  }, [ready]);
  const arrowLabels = { pt: 'Continuar a experiência', en: 'Continue the experience', es: 'Continuar la experiencia', it: 'Continua l’esperienza', fr: 'Continuer l’expérience', de: 'Erlebnis fortsetzen', ja: '体験を続ける', zh: '继续体验', ko: '체험 계속하기' } as const;
  const root = useRef<HTMLDivElement>(null), video = useRef<HTMLVideoElement>(null), rigHost = useRef<HTMLDivElement>(null), sprite = useRef<HTMLImageElement>(null);
  const trails = useRef<HTMLDivElement>(null);
  const pose = useRef<Pose | null>(null);
  const [mounted, setMounted] = useState(false);
  const [use3d, setUse3d] = useState(false);
  useEffect(() => { setMounted(true); syncHeroGate();
    // Preserve direct chapter links and browser back/forward. Passive scrolling never unlocks.
    if (location.hash && location.hash !== '#top' && location.hash !== '#main') { unlockHero(); const id = location.hash.slice(1); requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: 'instant' as ScrollBehavior })); }
  }, []);
  const advance = () => {
    if (!ready) return;
    setHint(false);
    video.current?.pause();
    root.current?.setAttribute('data-leaving', 'true');
    unlockHero();
    requestAnimationFrame(() => {
      const target = document.getElementById('portal');
      if (!target) return;
      window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY, behavior: isReduced() ? 'auto' : 'smooth' });
      target.querySelector<HTMLElement>('[data-focus-target]')?.focus({ preventScroll: true });
      history.replaceState(null, '', '#portal');
    });
  };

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
    const play = () => { if (isReduced() || root.current?.dataset.leaving === 'true') return; void v.play().catch(() => { root.current?.setAttribute('data-autoplay', 'blocked'); }); };
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting || document.documentElement.dataset.gjHeroUnlocked !== 'true') play(); else v.pause(); }, { threshold: 0.01 });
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
      const r = section.getBoundingClientRect(), h = el.offsetHeight || innerHeight, W = el.clientWidth || innerWidth;
      const span = Math.max(1, section.offsetHeight - h);
      const progress = clamp(-r.top / span);
      const curtain = d.dataset.gjHeroUnlocked === 'true' && !reduced ? clamp(1 - r.bottom / h) : 0;
      el.style.setProperty('--hero-curtain', String(curtain));
      if (el.dataset.leaving === 'true' && progress < 0.98 && r.bottom > h) { delete el.dataset.leaving; if (!reduced) void video.current?.play().catch(() => {}); }
      const done = progress >= 0.99 || reduced;
      const p = reduced ? 0 : done ? 0.28 : progress * 0.28;
      setReady(done);
      el.dataset.ready = String(done);
      if (r.top <= 1 && r.bottom > 1) d.dataset.gjZone = 'hero'; else if (d.dataset.gjZone === 'hero') delete d.dataset.gjZone;
      const reveal = ramp(p, 0.012, 0.065), join = ramp(p, 0.06, 0.146), burst = ramp(p, 0.17, 0.245), vanish = ramp(p, 0.23, 0.28);
      const spread = W < 700 ? 15 : 22;
      const cross = ramp(p, 0.135, 0.237);
      const scooterW = Math.max(118, Math.min(W * (W < 700 ? 0.34 : 0.17), 300));
      // SimFly original: deslocamento vertical, vista superior, passa sobre a palavra e sai pelo topo.
      const x = W * 0.5;
      const y = mix(h + scooterW * 0.75, -scooterW * 0.8, cross);
      const values: Record<string, string> = {
        '--go-x': `${-(1 - join) * spread - burst * 29}vw`, '--jet-x': `${(1 - join) * spread + burst * 29}vw`,
        '--title-y': `${(1 - reveal) * 35 - burst * 15}px`, '--title-alpha': String(reveal * (1 - burst)), '--split-angle': `${burst * 4}deg`,
        '--outline-alpha': String(ramp(p, 0.135, 0.15) * (1 - ramp(p, 0.226, 0.245))),
        '--jet-glint': String(ramp(p, 0.112, 0.143) * (1 - ramp(p, 0.175, 0.208))), '--jet-sweep': `${mix(135, -35, ramp(p, 0.12, 0.205))}%`,
        '--mask-x': `${x}px`, '--mask-w': `${scooterW * 0.75}px`,
      };
      Object.entries(values).forEach(([k, v]) => el.style.setProperty(k, v));
      const alpha = reduced ? 0 : ramp(p, 0.135, 0.15) * (1 - vanish);
      pose.current = alpha > 0.001 ? { x, y, width: scooterW, heading: -Math.PI / 2, pitch: 82, distance: h + scooterW * 0.75 - y, stand: 0, light: 0.35, opacity: alpha } : null;
      if (!want3d || rig.failed) applyPoseToImage(sprite.current, pose.current); else rig.kick();
      if (trails.current) {
        const tr = trails.current;
        tr.style.opacity = String(alpha * 0.9);
        tr.style.setProperty('--trail-x', `${x}px`);
        tr.style.setProperty('--trail-y', `${Math.max(0, y + scooterW * 0.48)}px`);
        tr.style.setProperty('--trail-length', `${Math.min(h * .24, Math.max(0,h - y - scooterW*.48))}px`);
      }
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
        {!use3d && <img ref={sprite} className="gj-sprite" src="/product/jet-top-90.webp" alt="" decoding="async" />}
      </div>
      <div className="gj-title gj-title--outline" aria-hidden="true"><span>GO</span><span>JET</span></div>
      <button type="button" className="gj-advance" aria-label={arrowLabels[lang]} hidden={!ready} onClick={advance}>
        <svg className="gj-advance__arrow" viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M16 5v21M7 17l9 9 9-9"/></svg>
      </button>
      {ready && hint && <div className="gj-advance-hint" aria-hidden="true">
        <span className="gj-advance-hint__ring" />
        <svg viewBox="0 0 36 42" fill="none" className="gj-advance-hint__hand">
          <path d="M12 21V6a3 3 0 0 1 6 0v13-3a3 3 0 0 1 6 0v3a3 3 0 0 1 6 0v3a3 3 0 0 1 5 2v4c0 8-5 12-12 12h-3c-5 0-7-3-10-7l-6-8a3.2 3.2 0 0 1 5-4l3 4" fill="#f5faff" stroke="#17344f" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round"/>
        </svg>
      </div>}
    </div>
  );
}
