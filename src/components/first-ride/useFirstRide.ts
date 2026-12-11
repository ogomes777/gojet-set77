'use client';
import { useEffect, type RefObject } from 'react';
import { clamp, mix, ramp, isReduced } from '@/experience/motion';
import { BUST } from '@/content/firstRide';
import { breath, cardDepth, firstRideTimeline, heartbeat } from './timeline';

type Refs = {
  section: RefObject<HTMLElement | null>; runway: RefObject<HTMLDivElement | null>; stage: RefObject<HTMLDivElement | null>;
  cover: RefObject<HTMLDivElement | null>; figure: RefObject<HTMLDivElement | null>; body: RefObject<HTMLDivElement | null>;
  video: RefObject<HTMLVideoElement | null>; pulse: RefObject<HTMLVideoElement | null>;
  viewport: RefObject<HTMLDivElement | null>; track: RefObject<HTMLOListElement | null>; wire: RefObject<SVGSVGElement | null>;
};

const FRAMES = BUST.frames, FPS = BUST.fps, LAST = FRAMES - 1;
/** Quadro do perfil frontal (yaw ≈ 0°) no vídeo: centro do balanço ambiente. */
const FRONT = 30;

/**
 * Ponto mais "grosso" do último glifo do título (transformada de distância num canvas pequeno):
 * o portal amplia a partir de dentro do traço, então a letra realmente engole a câmera.
 */
function portalOrigin(h2: HTMLElement, stage: DOMRect) {
  const walker = document.createTreeWalker(h2, NodeFilter.SHOW_TEXT);
  let last: Text | null = null;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if ((n.textContent || '').trim()) last = n as Text;
  const fallback = () => { const r = h2.getBoundingClientRect(); return { x: r.left + r.width / 2 - stage.left, y: r.top + r.height / 2 - stage.top, r: 8 }; };
  if (!last) return fallback();
  const txt = last.textContent || '';
  let i = txt.length - 1; while (i > 0 && !txt[i].trim()) i--;
  const range = document.createRange(); range.setStart(last, i); range.setEnd(last, i + 1);
  const rect = range.getBoundingClientRect();
  const host = last.parentElement; if (!host || !rect.width) return fallback();
  const cs = getComputedStyle(host);
  const size = parseFloat(cs.fontSize) || 100;
  const cv = document.createElement('canvas');
  const W = Math.ceil(size * 1.6), H = Math.ceil(size * 1.6);
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d', { willReadFrequently: true }); if (!ctx) return fallback();
  ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  ctx.textBaseline = 'alphabetic';
  const met = ctx.measureText(txt[i]);
  const bx = Math.round(size * 0.3), by = Math.round(size * 1.15);
  ctx.fillStyle = '#fff'; ctx.fillText(txt[i], bx, by);
  const px = ctx.getImageData(0, 0, W, H).data;
  // chamfer 2 passes
  const d = new Float32Array(W * H);
  for (let k = 0; k < W * H; k++) d[k] = px[k * 4 + 3] > 127 ? 1e6 : 0;
  for (let y = 1; y < H; y++) for (let x = 1; x < W - 1; x++) { const k = y * W + x; if (d[k]) d[k] = Math.min(d[k], d[k - 1] + 1, d[k - W] + 1, d[k - W - 1] + 1.41, d[k - W + 1] + 1.41); }
  let best = -1, bxk = 0, byk = 0;
  for (let y = H - 2; y >= 0; y--) for (let x = W - 2; x > 0; x--) {
    const k = y * W + x; if (d[k]) d[k] = Math.min(d[k], d[k + 1] + 1, d[k + W] + 1, d[k + W + 1] + 1.41, d[k + W - 1] + 1.41);
    if (d[k] > best) { best = d[k]; bxk = x; byk = y; }
  }
  if (best <= 0) return fallback();
  const ascent = met.fontBoundingBoxAscent || size * 0.9;
  const baseline = rect.top + ascent;
  return { x: rect.left + (bxk - bx) - stage.left, y: baseline + (byk - by) - stage.top, r: best };
}

/** Caminho suave pelos centros dos visuais dos episódios (o "sinal" que sai do cérebro e percorre a galeria). */
function wirePath(points: { x: number; y: number }[]) {
  if (!points.length) return '';
  let d = `M${points[0].x - 400},${points[0].y + 60} C${points[0].x - 200},${points[0].y + 60} ${points[0].x - 160},${points[0].y} ${points[0].x},${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], dx = (b.x - a.x) * 0.5, sway = i % 2 ? -1 : 1;
    d += ` C${a.x + dx},${a.y + sway * 120} ${b.x - dx},${b.y - sway * 120} ${b.x},${b.y}`;
  }
  const z = points[points.length - 1];
  return d + ` C${z.x + 200},${z.y} ${z.x + 240},${z.y + 80} ${z.x + 460},${z.y + 80}`;
}

export function useFirstRide(refs: Refs) {
  useEffect(() => {
    const section = refs.section.current, runway = refs.runway.current, stage = refs.stage.current, cover = refs.cover.current;
    const figure = refs.figure.current, body = refs.body.current, video = refs.video.current, pulse = refs.pulse.current;
    const viewport = refs.viewport.current, track = refs.track.current, wire = refs.wire.current;
    if (!section || !runway || !stage || !cover || !figure || !body || !video || !pulse || !viewport || !track || !wire) return;
    const h2 = cover.querySelector<HTMLElement>('h2')!;
    const cards = Array.from(track.children) as HTMLElement[];
    const rail = Array.from(stage.querySelectorAll<HTMLElement>('.gj-fr__rail i'));
    const line = wire.querySelector<SVGPathElement>('.gj-fr__wire-line')!, glow = wire.querySelector<SVGPathElement>('.gj-fr__wire-glow')!;
    const spark = wire.querySelector<SVGCircleElement>('.gj-fr__spark')!;
    const root = document.documentElement;
    const fine = matchMedia('(pointer: fine)');
    const reducedMq = matchMedia('(prefers-reduced-motion: reduce)');

    let raf = 0, alive = true, inView = false, loaded = false, primed = false;
    let travel = 0, W = 0, H = 0, origin = { x: 0, y: 0, r: 8 }, wireLen = 0, zoomMax = 42;
    /** Caixa do título com escala 1 (relativa ao palco): o portal escala a FONTE, não um bitmap, para ficar nítido. */
    let head = { x: 0, y: 0, font: 100 }, zoomed = false;
    const unzoom = () => { zoomed = false; for (const k of ['position', 'left', 'top', 'fontSize', 'whiteSpace', 'width', 'margin', 'transform'] as const) h2.style[k] = ''; };
    let cardCenters: number[] = [], cardW = 1, pad = 0;
    // estado do busto
    let cur = FRONT, shown = -1, pulseShown = -1, flare = 0, lastT = 0;
    let pointer = { x: 0.5, y: 0.5, w: 0, last: -1e9 };
    let touch: { id: number; x: number; y: number; mode?: 'x' | 'y' } | null = null;
    let drag = 0, dragLast = -1e9;
    let tilt = { x: 0, y: 0 };

    const mode = () => (isReduced() ? 'reduced' : root.dataset.motion === 'lite' ? 'lite' : 'cinematic');

    const load = () => {
      if (loaded || mode() !== 'cinematic') return;
      loaded = true;
      // escolhe a menor fonte que ainda entrega 1 px de vídeo por px de tela (4K nativo em telas densas)
      const portrait = stage.clientHeight > stage.clientWidth * 1.05;
      // ×1.8: o mergulho e o foco aproximam o cérebro; a fonte precisa aguentar o close
      const need = stage.clientHeight * (portrait ? 0.86 : 1.22) * Math.min(2.5, devicePixelRatio || 1) * 1.8;
      const save = !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
      const cap = save ? 1080 : fine.matches ? 2160 : 1440;
      const ok = BUST.sources.filter((s) => s.size <= cap);
      video.src = ([...ok].reverse().find((s) => s.size >= need) ?? ok[0]).src; video.preload = 'auto';
      pulse.src = BUST.pulse; pulse.preload = 'auto';
      const ready = () => { section.dataset.media = 'ready'; queue(); };
      video.addEventListener('loadeddata', ready, { once: true });
      video.load(); pulse.load();
    };
    /** iOS só decodifica quadros depois de um play(): toca mudo e pausa uma vez. */
    const prime = () => {
      if (primed || !loaded) return; primed = true;
      for (const v of [video, pulse]) { v.muted = true; const p = v.play(); if (p) p.then(() => v.pause()).catch(() => {}); }
    };

    const measure = () => {
      W = stage.clientWidth; H = stage.clientHeight;
      cardW = cards[0]?.offsetWidth || 1;
      pad = cards[0]?.offsetLeft || 0;
      cardCenters = cards.map((c) => c.offsetLeft + c.offsetWidth / 2);
      // percurso = do 1º ao último card centrado (o texto fantasma vaza do card e não conta)
      travel = cards.length ? Math.max(0, cardCenters[cardCenters.length - 1] - cardCenters[0]) : 0;
      // fio neural pelos visuais
      const pts = cards.map((c) => {
        const art = c.querySelector<HTMLElement>('.gj-fr__art') || c;
        return { x: c.offsetLeft + art.offsetLeft + art.offsetWidth / 2, y: art.offsetTop + art.offsetHeight * 0.55 };
      });
      const span = (cards.at(-1)?.offsetLeft ?? 0) + cardW + pad;
      wire.setAttribute('width', String(span)); wire.setAttribute('height', String(H));
      wire.setAttribute('viewBox', `0 0 ${span} ${H}`);
      const d = wirePath(pts); line.setAttribute('d', d); glow.setAttribute('d', d);
      wireLen = d ? line.getTotalLength() : 0;
      line.style.strokeDasharray = glow.style.strokeDasharray = `${wireLen} ${wireLen}`;
      // origem do portal (com escala 1 para medir)
      unzoom(); h2.style.transform = 'none';
      const sr = stage.getBoundingClientRect(), hr = h2.getBoundingClientRect();
      head = { x: hr.left - sr.left, y: hr.top - sr.top, font: parseFloat(getComputedStyle(h2).fontSize) || 100 };
      origin = portalOrigin(h2, sr);
      // o traço precisa crescer até cobrir o palco inteiro (limitado para a fonte não estourar)
      zoomMax = Math.max(24, Math.min(90, Math.hypot(W, H) / Math.max(2, origin.r * 2) * 0.62));
      h2.style.transform = '';
      queue();
    };

    const progress = () => {
      const r = runway.getBoundingClientRect();
      return clamp(-r.top / Math.max(1, runway.offsetHeight - stage.offsetHeight));
    };

    /** Geometria do busto: o centro do cérebro no quadro cai em (tx,ty) com escala k. */
    const placeFigure = (s: ReturnType<typeof firstRideTimeline>, now: number) => {
      const portrait = H > W * 1.05;
      const vh = H * (portrait ? 0.86 : 1.22);
      const vw = vh * BUST.aspect;
      const bx = BUST.brain.x * vw, by = BUST.brain.y * vh;
      // posição do cérebro na tela por cena
      const idle = { x: W * 0.5, y: H * (portrait ? 0.33 : 0.34) };
      const focus = { x: W * 0.5, y: H * 0.47 };
      const gal = { x: W * (portrait ? 0.5 : 0.36), y: H * (portrait ? 0.27 : 0.36) };
      let x = mix(idle.x, focus.x, s.focus), y = mix(idle.y, focus.y, s.focus);
      // mergulho: o cérebro nasce dentro do ponto final do título e a câmera recua até revelar o corpo
      const dv = s.dive * s.dive * (3 - 2 * s.dive);
      x = mix(x, origin.x, dv); y = mix(y, origin.y, dv);
      x = mix(x, gal.x, s.gallery); y = mix(y, gal.y, s.gallery);
      let k = (1 + 1.9 * s.focus) * mix(1, portrait ? 1.05 : 1.18, s.gallery);
      // entrada: o busto vem de trás das letras, levemente maior
      k *= mix(1, portrait ? 4.2 : 3.7, dv);
      // saída: a câmera desce (a cena sobe) e recua
      y -= s.exit * H * 0.55; k *= 1 - s.exit * 0.12;
      // inclinação sutil pelo cursor
      x += tilt.x * W * 0.012; y += tilt.y * H * 0.01;
      figure.style.width = `${vw}px`; figure.style.height = `${vh}px`;
      figure.style.transform = `translate3d(${x - bx * k}px,${y - by * k}px,0) scale(${k})`;
      figure.style.opacity = String(s.figure * mix(1, portrait ? 0.26 : 0.4, s.gallery));
      // respiração: ombros sobem, peito expande (origem na base do quadro)
      const b = breath(now / 1000);
      body.style.transformOrigin = `${bx}px ${vh}px`;
      body.style.transform = `translate3d(0,${-b * vh * 0.006}px,0) scale(${1 + b * 0.011})`;
      // pulso do cérebro: batimento duplo + flare de movimento, pequena dilatação em torno do cérebro
      const hb = heartbeat(now / 1000);
      const focusBoost = 0.35 * s.focus + 0.6 * s.dive * s.figure + 0.25 * s.gallery * (1 - Math.min(1, Math.abs(s.episode - Math.round(s.episode)) * 3));
      pulse.style.opacity = String(Math.min(0.8, 0.12 + 0.36 * hb + 0.8 * flare + 0.55 * focusBoost));
      pulse.style.transformOrigin = `${bx}px ${by}px`;
      pulse.style.transform = `scale(${1 + 0.018 * hb + 0.03 * flare})`;
    };

    /** Quadro-alvo: balanço ambiente vivo + cursor (absoluto, com inércia) + arrasto + caminhada da galeria. */
    const targetFrame = (s: ReturnType<typeof firstRideTimeline>, now: number) => {
      const t = now / 1000;
      const sway = FRONT + 17 * Math.sin(t * 0.37) + 6 * Math.sin(t * 0.91 + 1.3);
      const walk = 6 + s.track * 78; // na galeria o rosto acompanha os episódios
      let f = mix(sway, mix(walk, sway, 0.25), s.gallery);
      const pw = clamp(1 - (now - pointer.last - 2600) / 1400) * pointer.w;
      if (pw > 0) f = mix(f, pointer.x * LAST, pw);
      const dw = clamp(1 - (now - dragLast - 1800) / 1600);
      if (dw > 0) f = mix(f, clamp(drag / LAST) * LAST, dw);
      return Math.max(0, Math.min(LAST, f));
    };

    const seek = (v: HTMLVideoElement, frame: number) => {
      if (v.readyState < 1 || v.seeking) return false;
      v.currentTime = (frame + 0.5) / FPS; return true;
    };

    const draw = (now: number) => {
      raf = 0;
      if (!alive) return;
      const m = mode();
      const reduced = m === 'reduced';
      const p = progress();
      const s = firstRideTimeline(p, travel, reduced, zoomMax);
      section.dataset.phase = s.phase;
      if (section.dataset.tone !== s.tone) section.dataset.tone = s.tone;
      const st = section.style;
      st.setProperty('--fr-title', s.title.toFixed(4));
      st.setProperty('--fr-sweep', s.sweep.toFixed(4));
      st.setProperty('--fr-cover', s.cover.toFixed(4));
      st.setProperty('--fr-studio', s.studio.toFixed(4));
      st.setProperty('--fr-focus', s.focus.toFixed(4));
      st.setProperty('--fr-gallery', s.gallery.toFixed(4));
      st.setProperty('--fr-exit', s.exit.toFixed(4));
      st.setProperty('--fr-paper', s.paper.toFixed(4));
      st.setProperty('--fr-kicker', (ramp(p, 0.1, 0.16) * (1 - ramp(p, 0.172, 0.19))).toFixed(3));
      st.setProperty('--fr-hint', (ramp(p, 0.3, 0.34) * (1 - ramp(p, 0.42, 0.46))).toFixed(3));
      if (reduced) {
        unzoom(); figure.style.transform = ''; figure.style.width = ''; figure.style.height = ''; figure.style.opacity = '';
        track.style.transform = ''; wire.style.transform = '';
        for (const c of cards) { c.style.transform = ''; c.style.opacity = ''; c.style.removeProperty('--reveal'); c.style.removeProperty('--d'); }
        return;
      }
      // portal: a capa (noite + letras vazadas) cresce a partir de dentro do traço
      if (s.zoom > 1.0005) {
        const z = s.zoom; zoomed = true;
        Object.assign(h2.style, { position: 'absolute', margin: '0', whiteSpace: 'nowrap', width: 'max-content', transform: 'none',
          fontSize: `${head.font * z}px`, left: `${origin.x - (origin.x - head.x) * z}px`, top: `${origin.y - (origin.y - head.y) * z}px` });
      } else if (zoomed) unzoom();
      cover.style.visibility = s.cover <= 0.001 ? 'hidden' : '';

      const dt = Math.min(0.1, lastT ? (now - lastT) / 1000 : 0.016); lastT = now;
      if (m === 'cinematic' && s.figure > 0.001) {
        const target = targetFrame(s, now);
        const prev = cur;
        cur += (target - cur) * (1 - Math.exp(-dt * 7));
        const speed = Math.abs(cur - prev) / Math.max(0.001, dt); // quadros/s
        flare = Math.max(flare * Math.exp(-dt * 2.6), Math.min(0.55, speed / 70), s.move * 0.45);
        const f = Math.round(cur);
        if (f !== shown && seek(video, f)) shown = f;
        if (f !== pulseShown && seek(pulse, f)) pulseShown = f;
      }
      placeFigure(s, now);

      // galeria: track medido + profundidade por card
      const x = s.x;
      track.style.transform = `translate3d(${x}px,0,0)`;
      wire.style.transform = `translate3d(${x}px,0,0)`;
      const centre = viewport.clientWidth / 2 - x;
      const ep = Math.round(s.episode);
      cards.forEach((c, i) => {
        const d = (cardCenters[i] - centre) / Math.max(1, cardW + pad * 0.25);
        const k = cardDepth(d);
        const enter = s.gallery;
        c.style.setProperty('--d', d.toFixed(3));
        c.style.setProperty('--reveal', (k.reveal * (s.p < 0.7 ? enter : 1)).toFixed(3));
        c.style.transform = `translate3d(0,${(1 - enter) * 60 + k.lift}px,0) perspective(1400px) rotateY(${(k.rotate + tilt.x * 4).toFixed(2)}deg) rotateX(${(-tilt.y * 3).toFixed(2)}deg) scale(${k.scale.toFixed(4)})`;
        c.style.opacity = (k.alpha * enter).toFixed(3);
        c.style.setProperty('--float', (Math.sin(now / 1000 * 0.9 + i * 1.7) * 0.5 + Math.sin(now / 1000 * 0.43 + i) * 0.5).toFixed(3));
        c.toggleAttribute('data-current', i === ep && s.gallery > 0.5);
      });
      rail.forEach((r, i) => r.style.setProperty('--on', String(clamp(1 - Math.abs(s.episode - i)) * s.gallery)));
      const drawn = wireLen * clamp(s.track * 1.04 + 0.02);
      line.style.strokeDashoffset = glow.style.strokeDashoffset = String(wireLen - drawn);
      if (wireLen) { const pt = line.getPointAtLength(drawn); spark.setAttribute('cx', String(pt.x)); spark.setAttribute('cy', String(pt.y)); }
      wire.style.opacity = String(s.gallery);
      st.setProperty('--fr-episode', s.episode.toFixed(3));
      st.setProperty('--fr-pass', s.pass.toFixed(4));
      st.setProperty('--fr-move', s.move.toFixed(4));

      // laço contínuo só quando a figura está viva na tela
      if (inView && !document.hidden && m === 'cinematic' && (s.figure > 0.001 || s.cover > 0)) queue();
    };
    const queue = () => { if (alive && !raf) raf = requestAnimationFrame(draw); };

    const onMove = (e: PointerEvent) => {
      const r = stage.getBoundingClientRect();
      tilt = { x: (e.clientX - r.left) / r.width * 2 - 1, y: (e.clientY - r.top) / r.height * 2 - 1 };
      if (e.pointerType === 'mouse') {
        pointer = { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height), w: 1, last: performance.now() };
        queue(); return;
      }
      if (!touch || touch.id !== e.pointerId) return;
      const dx = e.clientX - touch.x, dy = e.clientY - touch.y;
      if (!touch.mode) { if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return; touch.mode = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y'; if (touch.mode === 'x') drag = cur; }
      if (touch.mode === 'x') { drag = Math.max(0, Math.min(LAST, drag + dx / Math.max(1, r.width) * LAST * 1.25)); dragLast = performance.now(); touch.x = e.clientX; touch.y = e.clientY; queue(); }
    };
    const onDown = (e: PointerEvent) => { prime(); if (e.pointerType !== 'mouse') touch = { id: e.pointerId, x: e.clientX, y: e.clientY }; };
    const onUp = () => { touch = null; };
    const onLeave = (e: PointerEvent) => { if (e.pointerType === 'mouse') pointer.last = performance.now() - 1500; tilt = { x: 0, y: 0 }; touch = null; };

    const io = new IntersectionObserver((entries) => {
      for (const en of entries) {
        if (en.target === runway) { inView = en.isIntersecting; if (inView) queue(); }
        else if (en.isIntersecting) load();
      }
    }, { rootMargin: '0px' });
    io.observe(runway);
    const near = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) load(); }, { rootMargin: '150% 0px 150% 0px' });
    near.observe(runway);

    const ro = new ResizeObserver(measure); [runway, stage, viewport, track].forEach((n) => ro.observe(n));
    const mo = new MutationObserver(() => { load(); measure(); });
    mo.observe(root, { attributes: true, attributeFilter: ['data-motion', 'data-theme', 'lang'] });
    const mo2 = new MutationObserver(measure); mo2.observe(h2, { childList: true, subtree: true, characterData: true });
    const onScroll = () => queue();
    addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', measure); addEventListener('pageshow', measure);
    stage.addEventListener('pointermove', onMove, { passive: true }); stage.addEventListener('pointerdown', onDown, { passive: true });
    stage.addEventListener('pointerup', onUp); stage.addEventListener('pointercancel', onUp); stage.addEventListener('pointerleave', onLeave);
    addEventListener('touchstart', prime, { passive: true, once: true }); addEventListener('click', prime, { passive: true, once: true });
    const vis = () => { if (!document.hidden) queue(); };
    document.addEventListener('visibilitychange', vis);
    reducedMq.addEventListener('change', measure); fine.addEventListener('change', queue);
    document.fonts?.ready.then(() => { if (alive && section.isConnected) measure(); });
    measure();

    return () => {
      alive = false; cancelAnimationFrame(raf); io.disconnect(); near.disconnect(); ro.disconnect(); mo.disconnect(); mo2.disconnect();
      removeEventListener('scroll', onScroll); removeEventListener('resize', measure); removeEventListener('pageshow', measure);
      stage.removeEventListener('pointermove', onMove); stage.removeEventListener('pointerdown', onDown);
      stage.removeEventListener('pointerup', onUp); stage.removeEventListener('pointercancel', onUp); stage.removeEventListener('pointerleave', onLeave);
      removeEventListener('touchstart', prime); removeEventListener('click', prime);
      document.removeEventListener('visibilitychange', vis); reducedMq.removeEventListener('change', measure); fine.removeEventListener('change', queue);
      video.pause(); pulse.pause();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
