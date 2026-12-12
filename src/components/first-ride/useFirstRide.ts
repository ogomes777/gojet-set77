'use client';
import { useEffect, type RefObject } from 'react';
import { clamp, mix, ramp, isReduced } from '@/experience/motion';
import { BUST } from '@/content/firstRide';
import { breath, cardDepth, copyGlow, copyIn, firstRideTimeline, panelProgress, type FirstRideState } from './timeline';

type Refs = {
  section: RefObject<HTMLElement | null>; runway: RefObject<HTMLDivElement | null>; stage: RefObject<HTMLDivElement | null>;
  cover: RefObject<HTMLDivElement | null>; figure: RefObject<HTMLDivElement | null>; body: RefObject<HTMLDivElement | null>;
  video: RefObject<HTMLVideoElement | null>; dive: RefObject<HTMLImageElement | null>;
  viewport: RefObject<HTMLDivElement | null>; track: RefObject<HTMLOListElement | null>; wire: RefObject<SVGSVGElement | null>;
};

const FRAMES = BUST.frames, FPS = BUST.fps, LAST = FRAMES - 1;
/** Quadro do perfil frontal (yaw ≈ 0°) no vídeo: centro do balanço ambiente. */
const FRONT = BUST.dive.frame;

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
    const figure = refs.figure.current, body = refs.body.current, video = refs.video.current, dive = refs.dive.current;
    const viewport = refs.viewport.current, track = refs.track.current, wire = refs.wire.current;
    if (!section || !runway || !stage || !cover || !figure || !body || !video || !viewport || !track || !wire) return;
    const h2 = cover.querySelector<HTMLElement>('h2')!;
    const cards = Array.from(track.children) as HTMLElement[];
    const rail = Array.from(stage.querySelectorAll<HTMLElement>('.gj-fr__rail i'));
    /** Peças de cada cena: a cena se monta quando o painel chega ao centro (e se desmonta na volta). */
    type Piece = { el: HTMLImageElement; ground: boolean; dx: number; dy: number; rot: number; s0: number; from: number; last: string };
    const scenes = cards.map((c) => {
      const art = c.querySelector<HTMLElement>('.gj-fr__art[data-parts]');
      const imgs = art ? Array.from(art.querySelectorAll<HTMLImageElement>('.gj-fr__part')) : [];
      const n = Math.max(1, imgs.filter((im) => im.dataset.part !== 'ground').length);
      const pieces: Piece[] = imgs.map((el) => {
        const ground = el.dataset.part === 'ground';
        const cx = +(el.dataset.cx ?? 0.5) - 0.5, cy = +(el.dataset.cy ?? 0.5) - 0.5, depth = +(el.dataset.depth ?? 0.5), k = +(el.dataset.order ?? 0);
        // direção: do centro da cena para fora (peças centrais saem num ângulo pela ordem); as mais próximas vêm de mais longe e maiores
        const len = Math.hypot(cx, cy), ang = len > 0.04 ? Math.atan2(cy, cx) : (k * 2.4) - 1.2;
        const reach = 0.32 + (1 - depth) * 0.42;
        return { el, ground, dx: Math.cos(ang) * reach, dy: Math.sin(ang) * reach * 0.8, rot: (k % 2 ? 1 : -1) * (9 + (1 - depth) * 16),
          s0: mix(0.72, 1.35, 1 - depth), from: ground ? 0.55 : (k / n) * 0.5, last: '' };
      });
      return { art, pieces, w: 1, built: false };
    });
    const line = wire.querySelector<SVGPathElement>('.gj-fr__wire-line')!;
    const spark = wire.querySelector<SVGCircleElement>('.gj-fr__spark')!;
    const root = document.documentElement;
    const fine = matchMedia('(pointer: fine)');
    const reducedMq = matchMedia('(prefers-reduced-motion: reduce)');

    let raf = 0, alive = true, inView = false, loaded = false, primed = false;
    let W = 0, H = 0, travel = 0, wireLen = 0, zoomMax = 42, cardW = 1;
    let origin = { x: 0, y: 0, r: 8 };
    /** Caixa do título com escala 1 (relativa ao palco): o portal escala a FONTE, não um bitmap, para ficar nítido. */
    let head = { x: 0, y: 0, w: 0, font: 100 }, zoomed = false;
    let centers: number[] = [];
    // busto: quadro atual (giro) e inclinação (olhar para cima/baixo), ambos com inércia
    let yaw = FRONT, shown = -1, landed = -1, diveA = 0, settle = false, kSize = 1, pitch = 0, lastT = 0, lastScroll = scrollY, scrollV = 0;
    let pointer = { x: 0.5, y: 0.5, inside: false };
    let touch: { id: number; x: number; y: number; mode?: 'x' | 'y' } | null = null;
    /** Arrasto horizontal no toque: deslocamento do giro (quadros) que fica onde o dedo deixou. */
    let drag = 0;
    // paralaxe do cursor (camadas separadas reagem em profundidades diferentes)
    let tilt = { x: 0, y: 0 }, tiltS = { x: 0, y: 0 };

    const unzoom = () => { zoomed = false; for (const k of ['position', 'left', 'top', 'fontSize', 'width', 'maxWidth', 'margin', 'transform', 'transformOrigin'] as const) h2.style[k] = ''; };
    const mode = () => (isReduced() ? 'reduced' : root.dataset.motion === 'lite' ? 'lite' : 'cinematic');

    const load = () => {
      if (loaded) return;
      // imagens dos episódios já decodificadas antes de entrarem na tela (sem "pipocar")
      for (const img of track.querySelectorAll('img')) img.loading = 'eager';
      for (const sc of scenes) {
        const hi = (sc.art?.clientWidth ?? 0) * (devicePixelRatio || 1) > 820;
        for (const pc of sc.pieces) { const src = (hi ? pc.el.dataset.src : pc.el.dataset.src800) ?? ''; if (src && !pc.el.getAttribute('src')) pc.el.src = src; }
      }
      if (mode() !== 'cinematic') return;
      loaded = true;
      // menor fonte que ainda entrega 1 px de vídeo por px de tela no close do mergulho (4K nativo em telas densas)
      const portrait = stage.clientHeight > stage.clientWidth * 1.05;
      const need = stage.clientHeight * (portrait ? 0.86 : 1.22) * Math.min(2.5, devicePixelRatio || 1) * 1.8;
      const save = !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
      const cap = save ? 1080 : fine.matches ? 2160 : 1440;
      const ok = BUST.sources.filter((s) => s.size <= cap);
      video.src = ([...ok].reverse().find((s) => s.size >= need) ?? ok[0]).src;
      video.preload = 'auto';
      // o pôster só sai quando o quadro pedido já está pintado: nada de piscar
      const ready = () => { video.removeEventListener('seeked', ready); section.dataset.media = 'ready'; queue(); };
      video.addEventListener('loadeddata', () => { video.addEventListener('seeked', ready); shown = -1; queue(); }, { once: true });
      video.load();
    };
    /** iOS só decodifica quadros depois de um play(): toca mudo e pausa uma vez. */
    const prime = () => {
      if (primed || !loaded) return; primed = true;
      video.muted = true; const pr = video.play(); if (pr) pr.then(() => video.pause()).catch(() => {});
    };

    const measure = () => {
      W = stage.clientWidth; H = stage.clientHeight;
      cardW = cards[0]?.offsetWidth || 1;
      for (const sc of scenes) sc.w = sc.art?.clientWidth || 1;
      centers = cards.map((c) => c.offsetLeft + c.offsetWidth / 2);
      // percurso = do 1º ao último painel centrado (a palavra de fundo vaza do card e não conta)
      travel = cards.length ? Math.max(0, centers[centers.length - 1] - centers[0]) : 0;
      const pts = cards.map((c) => {
        const art = c.querySelector<HTMLElement>('.gj-fr__art') ?? c.querySelector<HTMLElement>('.gj-fr__links') ?? c;
        return { x: c.offsetLeft + art.offsetLeft + art.offsetWidth / 2, y: art.offsetTop + art.offsetHeight * 0.55 };
      });
      const span = (cards.at(-1)?.offsetLeft ?? 0) + cardW + (cards[0]?.offsetLeft ?? 0);
      wire.setAttribute('width', String(span)); wire.setAttribute('height', String(H));
      wire.setAttribute('viewBox', `0 0 ${span} ${H}`);
      const d = wirePath(pts); line.setAttribute('d', d);
      wireLen = d ? line.getTotalLength() : 0;
      line.style.strokeDasharray = `${wireLen} ${wireLen}`;
      unzoom(); h2.style.transform = 'none';
      const sr = stage.getBoundingClientRect(), hr = h2.getBoundingClientRect();
      head = { x: hr.left - sr.left, y: hr.top - sr.top, w: hr.width, font: parseFloat(getComputedStyle(h2).fontSize) || 100 };
      origin = portalOrigin(h2, sr);
      // o ponto final cresce até cobrir o palco INTEIRO (canto mais distante): a noite sai pela borda do ponto,
      // sem véu nem opacidade intermediária sobre o cérebro
      const far = Math.max(Math.hypot(origin.x, origin.y), Math.hypot(W - origin.x, origin.y), Math.hypot(origin.x, H - origin.y), Math.hypot(W - origin.x, H - origin.y));
      zoomMax = Math.max(24, Math.min(600, (far / Math.max(2, origin.r)) * 1.08));
      h2.style.transform = '';
      queue();
    };

    const progress = () => {
      const r = runway.getBoundingClientRect();
      return clamp(-r.top / Math.max(1, runway.offsetHeight - stage.offsetHeight));
    };
    /** Entrada do capítulo antes de fixar: 0 com o topo na base da tela, 1 ao fixar. */
    const entering = () => clamp(1 - runway.getBoundingClientRect().top / Math.max(1, H || innerHeight));

    /** Busto: o centro do cérebro no quadro cai no ponto da cena, com escala, respiração e olhar vertical. */
    const placeFigure = (s: FirstRideState, now: number) => {
      const portrait = H > W * 1.05;
      const vh = H * (portrait ? 0.86 : 1.22), vw = vh * BUST.aspect;
      const bx = BUST.brain.x * vw, by = BUST.brain.y * vh;
      const dv = s.dive * s.dive * (3 - 2 * s.dive);
      // cena: busto central → na galeria recua para o fundo; no mergulho o cérebro nasce dentro do ponto final
      // travelling: o busto está no fundo, então desliza devagar no sentido oposto ao da câmera e recua um pouco quando ela viaja
      const truck = (s.track - 0.5) * (portrait ? 0.16 : 0.24);
      let x = mix(W * 0.5, W * ((portrait ? 0.5 : 0.36) - truck), s.gallery);
      let y = mix(H * (portrait ? 0.33 : 0.34), H * (portrait ? 0.27 : 0.36), s.gallery);
      x = mix(x, origin.x, dv); y = mix(y, origin.y, dv);
      // impulso: enquanto o ponto cresce, a câmera também avança no cérebro (acelera junto com o ponto); depois recua
      const push = mix(0.7, 1, s.portal * s.portal);
      let k = mix(1, portrait ? 1.05 : 1.18, s.gallery) * mix(1, (portrait ? 3.2 : 3) * push, dv) * (1 - s.move * 0.05);
      y -= s.exit * H * 0.55; k *= 1 - s.exit * 0.12;
      x += tiltS.x * W * 0.01; y += tiltS.y * H * 0.008;
      // escala por TAMANHO (não por transform scale): vídeo e still são desenhados na resolução real da tela em todo
      // quadro; com scale() o navegador ampliava uma rasterização antiga (borrado) e só refazia ao parar a rolagem
      // fora do mergulho a escala varia pouco (galeria): mantém o tamanho e ajusta o resto por transform, sem relayout
      if (s.dive > 0.001 || Math.abs(k / kSize - 1) > 0.06) kSize = k;
      const fw = vw * kSize, fh = vh * kSize, sc = k / kSize;
      if (figure.dataset.w !== fw.toFixed(1)) { figure.dataset.w = fw.toFixed(1); figure.style.width = `${fw.toFixed(1)}px`; figure.style.height = `${fh.toFixed(1)}px`; }
      figure.style.transform = `translate3d(${(x - bx * k).toFixed(1)}px,${(y - by * k).toFixed(1)}px,0)${sc !== 1 ? ` scale(${sc.toFixed(4)})` : ''}`;
      figure.style.opacity = (s.figure * mix(1, portrait ? 0.26 : 0.43, s.gallery)).toFixed(3);
      // respiração (ombros sobem, peito expande) + olhar para cima/baixo com pivô no pescoço
      const b = breath(now / 1000);
      body.style.transformOrigin = `${(bx * kSize).toFixed(1)}px ${(fh * 0.52).toFixed(1)}px`;
      body.style.transform = `translate3d(0,${(-b * fh * 0.006 + pitch * fh * 0.012).toFixed(2)}px,0) perspective(${(fh * 2.2).toFixed(0)}px) rotateX(${(-pitch * 9).toFixed(2)}deg) scale(${(1 + b * 0.011).toFixed(4)})`;
    };

    /** Quadro-alvo do giro: balanço ambiente vivo + cursor (absoluto) + arrasto + caminhada da galeria. */
    /**
     * Giro do rosto: só se mexe quando a pessoa mexe (cursor, arrasto) ou rola a galeria — nada de balanço sozinho.
     * No mergulho o rosto fica de frente (o quadro bate com o still em alta do cérebro).
     */
    const targetYaw = (s: FirstRideState) => {
      const base = mix(FRONT, FRONT + (s.track - 0.5) * 56, s.gallery);
      const hand = (pointer.inside ? (pointer.x - 0.5) * LAST * 0.9 : 0) + drag;
      // dentro do ponto a cabeça fica de frente; assim que a câmera começa a recuar, o cursor/toque já respondem
      return Math.max(0, Math.min(LAST, base + hand * (1 - ramp(s.dive, 0.5, 0.85))));
    };
    const targetPitch = (s: FirstRideState) => {
      // desktop: altura do cursor; toque: a própria rolagem do dedo (sem capturar o scroll)
      const fromPointer = pointer.inside ? (pointer.y - 0.45) * 2 : 0;
      const fromScroll = Math.max(-1, Math.min(1, scrollV / 2200));
      // o cursor inclina junto com o giro; a rolagem só inclina fora do mergulho (o arrasto não pode girar o cérebro)
      return Math.max(-1, Math.min(1, fromPointer * (1 - ramp(s.dive, 0.5, 0.85)) + fromScroll * clamp(1 - s.dive / 0.1)));
    };

    const draw = (now: number) => {
      raf = 0;
      if (!alive) return;
      const m = mode();
      const reduced = m === 'reduced';
      const p = progress();
      const s = firstRideTimeline(p, travel, reduced, zoomMax, entering());
      section.dataset.phase = s.phase;
      if (section.dataset.tone !== s.tone) section.dataset.tone = s.tone;
      const st = section.style;
      st.setProperty('--fr-title', s.title.toFixed(4));
      st.setProperty('--fr-sweep', s.sweep.toFixed(4));
      st.setProperty('--fr-kicker', s.kicker.toFixed(4));
      st.setProperty('--fr-cover', s.cover.toFixed(4));
      st.setProperty('--fr-studio', s.studio.toFixed(4));
      // Pure scroll envelope: blue entry, controlled exposure, then clear studio.
      const blue = reduced ? 0 : ramp(p, .155, .208) * (1 - ramp(p, .218, .345));
      const clear = reduced ? 1 : ramp(p, .215, .355);
      st.setProperty('--fr-entry-blue', blue.toFixed(4));
      st.setProperty('--fr-clear', clear.toFixed(4));
      st.setProperty('--fr-optical-life', (reduced ? 0 : s.gallery * (1 - s.exit)).toFixed(4));
      st.setProperty('--fr-gallery', s.gallery.toFixed(4));
      st.setProperty('--fr-exit', s.exit.toFixed(4));
      st.setProperty('--fr-paper', s.paper.toFixed(4));
      st.setProperty('--fr-hint', s.hint.toFixed(3));
      st.setProperty('--fr-episode', s.episode.toFixed(3));
      if (reduced) {
        unzoom(); cover.style.visibility = '';
        for (const el of [figure, body, track, wire, viewport]) el.style.transform = '';
        figure.style.width = figure.style.height = figure.style.opacity = '';
        for (const c of cards) { c.style.transform = c.style.opacity = ''; c.removeAttribute('style'); c.inert = false; }
        for (const sc of scenes) for (const pc of sc.pieces) { pc.el.style.transform = pc.el.style.opacity = ''; pc.last = ''; }
        return;
      }
      // portal: a capa (noite + letras vazadas) cresce a partir de dentro do ponto final
      if (s.zoom > 1.0005) {
        const z = s.zoom; zoomed = true;
        // a fonte cresce nítida até ~8000 px (o navegador limita o tamanho de fonte); dali em diante só o disco do ponto
        // está na tela e o resto da escala vai por transform, ancorado no mesmo ponto
        const zf = Math.min(z, 8000 / Math.max(1, head.font)), left = origin.x - (origin.x - head.x) * zf, top = origin.y - (origin.y - head.y) * zf;
        // mesma caixa do repouso escalada (mesmas quebras de linha): o ponto final não sai da origem em nenhum quadro
        Object.assign(h2.style, { position: 'absolute', margin: '0', width: `${head.w * zf}px`, maxWidth: 'none',
          transformOrigin: `${(origin.x - left).toFixed(1)}px ${(origin.y - top).toFixed(1)}px`,
          transform: z > zf ? `scale(${(z / zf).toFixed(4)})` : 'none',
          fontSize: `${head.font * zf}px`, left: `${left}px`, top: `${top}px` });
      } else if (zoomed) unzoom();
      cover.style.visibility = s.cover <= 0.001 ? 'hidden' : '';

      const dt = Math.min(0.1, lastT ? (now - lastT) / 1000 : 0.016); lastT = now;
      const ease = 1 - Math.exp(-dt * 7);
      scrollV *= Math.exp(-dt * 3.2);
      tiltS.x += (tilt.x - tiltS.x) * ease; tiltS.y += (tilt.y - tiltS.y) * ease;
      const live = m === 'cinematic' && s.figure > 0.001;
      if (live) {
        yaw += (targetYaw(s) - yaw) * ease;
        pitch += (targetPitch(s) - pitch) * (1 - Math.exp(-dt * 4));
        const f = Math.round(yaw);
        if (f !== shown && video.readyState >= 1 && !video.seeking) { video.currentTime = (f + 0.5) / FPS; shown = f; }
      }
      placeFigure(s, now);
      // mergulho: o vídeo é ampliado até ~3.7×; por cima, o still 2× do mesmo quadro (cérebro nativo) e dissolve na saída
      if (dive) {
        const target = landed === FRONT && shown === FRONT && section.dataset.media === 'ready' ? ramp(s.dive, 0.08, 0.3) : 0;
        diveA += (target - diveA) * (1 - Math.exp(-dt * 16)); if (Math.abs(target - diveA) < 0.004) diveA = target;
        const a = diveA, key = a.toFixed(3);
        if (a !== target) settle = true;
        if (dive.dataset.a !== key) { dive.dataset.a = key; dive.style.opacity = key; dive.style.visibility = a > 0 ? 'visible' : 'hidden'; }
      }

      // galeria: track medido + profundidade por painel; camadas (fundo, visual, texto) com paralaxes próprias
      // câmera: gira para o lado da viagem e abre o quadro no meio do deslocamento; pousa reta em cada painel
      viewport.style.transform = `translate3d(0,${(-s.exit * H * 0.34).toFixed(1)}px,0) perspective(${(W * 1.1).toFixed(0)}px) rotateY(${(-s.move * 4).toFixed(3)}deg) scale(${(1 - s.move * 0.07).toFixed(4)})`;
      st.setProperty('--fr-move', s.move.toFixed(4));
      st.setProperty('--fr-track', s.track.toFixed(4));
      track.style.transform = wire.style.transform = `translate3d(${s.x.toFixed(1)}px,0,0)`;
      track.style.setProperty('--tx', tiltS.x.toFixed(3)); track.style.setProperty('--ty', tiltS.y.toFixed(3));
      const centre = viewport.clientWidth / 2 - s.x;
      const ep = Math.round(s.episode);
      cards.forEach((c, i) => {
        const d = (centers[i] - centre) / Math.max(1, cardW);
        const k = cardDepth(d), glow = copyGlow(i - s.scan);
        c.style.setProperty('--d', d.toFixed(3));
        c.style.setProperty('--reveal', (k.reveal * (s.p < 0.7 ? s.gallery : 1)).toFixed(3));
        c.style.setProperty('--glow-pos', glow.pos.toFixed(3));
        c.style.setProperty('--glow', (glow.power * s.gallery).toFixed(3));
        c.style.setProperty('--copy', copyIn(i, s.p, s.scan).toFixed(3));
        c.style.transform = `translate3d(0,${((1 - s.gallery) * 60 + k.lift).toFixed(1)}px,0) perspective(1600px) rotateY(${k.rotate.toFixed(2)}deg) scale(${k.scale.toFixed(4)})`;
        c.style.opacity = (k.alpha * s.gallery).toFixed(3);
        const current = i === ep && s.gallery > 0.5;
        c.toggleAttribute('data-current', current);
        const sc = scenes[i];
        if (sc.pieces.length) {
          // montagem: começa ao entrar pela direita e termina um pouco antes do painel pousar (nada ainda voando na leitura); o 1º painel monta com a entrada da galeria
          const A = i === 0 ? ramp(s.p, 0.335, 0.405) : clamp((s.scan - i + 0.72) / 0.6);
          // montada: volta para o quadro único idêntico (sem costura entre peças, menos camadas na GPU)
          const built = A >= 0.999;
          if (sc.built !== built) { sc.built = built; sc.art?.toggleAttribute('data-built', built); if (built) for (const pc of sc.pieces) pc.last = ''; }
          if (!built) for (const pc of sc.pieces) {
            // acelera e encaixa (ímã): quase nada de tempo meio alinhado ao lado do próprio encaixe
            const a = clamp((A - pc.from) / (pc.ground ? 0.45 : 0.5)), e = a * a, r = 1 - e;
            const key = pc.ground ? a.toFixed(3) : e.toFixed(4);
            if (key === pc.last) continue;
            pc.last = key;
            if (pc.ground) { pc.el.style.opacity = a.toFixed(3); continue; }
            pc.el.style.transform = r < 1e-4 ? '' : `translate3d(${(pc.dx * sc.w * r).toFixed(1)}px,${(pc.dy * sc.w * r).toFixed(1)}px,0) rotate(${(pc.rot * r).toFixed(2)}deg) scale(${(1 + (pc.s0 - 1) * r).toFixed(4)})`;
            pc.el.style.opacity = Math.min(1, a * 1.8).toFixed(3);
          }
        }
      });
      rail.forEach((r, i) => r.style.setProperty('--on', (clamp(1 - Math.abs(s.episode - i)) * s.gallery).toFixed(3)));
      const drawn = wireLen * clamp(s.track * 1.02 + 0.01);
      line.style.strokeDashoffset = String(wireLen - drawn);
      if (wireLen) { const pt = line.getPointAtLength(drawn); spark.setAttribute('cx', pt.x.toFixed(1)); spark.setAttribute('cy', pt.y.toFixed(1)); }
      wire.style.opacity = s.gallery.toFixed(3);

      // laço contínuo só enquanto há algo vivo na tela (busto respirando ou paralaxe assentando)
      const settling = settle || Math.abs(tilt.x - tiltS.x) + Math.abs(tilt.y - tiltS.y) > 0.002; settle = false;
      if (inView && !document.hidden && (live || settling)) queue();
    };
    const queue = () => { if (alive && !raf) raf = requestAnimationFrame(draw); };

    const onMove = (e: PointerEvent) => {
      const r = stage.getBoundingClientRect();
      const nx = clamp((e.clientX - r.left) / r.width), ny = clamp((e.clientY - r.top) / r.height);
      if (e.pointerType === 'mouse') {
        tilt = { x: nx * 2 - 1, y: ny * 2 - 1 };
        pointer = { x: nx, y: ny, inside: true };
        queue(); return;
      }
      if (!touch || touch.id !== e.pointerId) return;
      const dx = e.clientX - touch.x, dy = e.clientY - touch.y;
      if (!touch.mode) { if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return; touch.mode = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y'; }
      if (touch.mode === 'x') { drag = Math.max(-LAST * 0.5, Math.min(LAST * 0.5, drag + dx / Math.max(1, r.width) * LAST * 1.25)); touch.x = e.clientX; touch.y = e.clientY; queue(); }
    };
    const onDown = (e: PointerEvent) => { prime(); if (e.pointerType !== 'mouse') touch = { id: e.pointerId, x: e.clientX, y: e.clientY }; };
    const onUp = () => { touch = null; };
    const onLeave = (e: PointerEvent) => { if (e.pointerType === 'mouse') pointer.inside = false; tilt = { x: 0, y: 0 }; touch = null; queue(); };
    const onScroll = () => {
      const now = performance.now(), y = scrollY;
      const dt = Math.max(8, now - (lastScrollT || now - 16));
      scrollV = Math.max(-4000, Math.min(4000, scrollV * 0.5 + ((y - lastScroll) / dt) * 1000 * 0.5));
      lastScroll = y; lastScrollT = now;
      queue();
    };
    let lastScrollT = 0;
    /** Teclado: um link do painel de guias focado leva a galeria até ele (nada focável fica escondido). */
    const onFocus = (e: FocusEvent) => {
      const li = (e.target as HTMLElement).closest<HTMLElement>('.gj-fr__ep');
      if (!li || mode() === 'reduced') return;
      const i = cards.indexOf(li);
      const span = runway.offsetHeight - stage.offsetHeight;
      const top = runway.getBoundingClientRect().top + scrollY;
      scrollTo({ top: top + panelProgress(i) * span, behavior: 'instant' as ScrollBehavior });
    };

    /** Toque: o cartão de vidro acompanha o dedo que passa sobre os guias (sem capturar o scroll). */
    let hot: HTMLElement | null = null, cool = 0;
    const setHot = (a: HTMLElement | null) => { if (a === hot) return; hot?.removeAttribute('data-hot'); hot = a; a?.setAttribute('data-hot', ''); };
    const onTouch = (e: TouchEvent) => {
      clearTimeout(cool);
      const t = e.touches[0]; if (!t) return;
      setHot(document.elementFromPoint(t.clientX, t.clientY)?.closest<HTMLElement>('.gj-fr__links a') ?? null);
    };
    const onTouchEnd = () => { clearTimeout(cool); cool = window.setTimeout(() => setHot(null), 700); };

    const io = new IntersectionObserver((entries) => { for (const en of entries) { inView = en.isIntersecting; if (inView) queue(); } });
    io.observe(runway);
    const near = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) load(); }, { rootMargin: '150% 0px 150% 0px' });
    near.observe(runway);
    const ro = new ResizeObserver(measure); [runway, stage, viewport, track].forEach((n) => ro.observe(n));
    const mo = new MutationObserver(() => { load(); measure(); });
    mo.observe(root, { attributes: true, attributeFilter: ['data-motion', 'data-theme', 'lang'] });
    const mo2 = new MutationObserver(measure); mo2.observe(h2, { childList: true, subtree: true, characterData: true });
    addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', measure); addEventListener('pageshow', measure);
    stage.addEventListener('pointermove', onMove, { passive: true }); stage.addEventListener('pointerdown', onDown, { passive: true });
    stage.addEventListener('pointerup', onUp); stage.addEventListener('pointercancel', onUp); stage.addEventListener('pointerleave', onLeave);
    track.addEventListener('focusin', onFocus);
    // quadro realmente apresentado na tela (não só pedido): o still do mergulho só aparece sobre o quadro de frente
    type RVFC = HTMLVideoElement & { requestVideoFrameCallback?: (cb: (t: number, md: { mediaTime: number }) => void) => number; cancelVideoFrameCallback?: (id: number) => void };
    const rv = video as RVFC;
    let rvfc = 0;
    const onFrame = (_t: number, md: { mediaTime: number }) => { landed = Math.round(md.mediaTime * FPS); queue(); rvfc = rv.requestVideoFrameCallback!(onFrame); };
    const onSeeked = () => { landed = shown; queue(); };
    if (rv.requestVideoFrameCallback) rvfc = rv.requestVideoFrameCallback(onFrame); else video.addEventListener('seeked', onSeeked);
    stage.addEventListener('touchstart', onTouch, { passive: true }); stage.addEventListener('touchmove', onTouch, { passive: true });
    stage.addEventListener('touchend', onTouchEnd); stage.addEventListener('touchcancel', onTouchEnd);
    addEventListener('touchstart', prime, { passive: true, once: true }); addEventListener('click', prime, { passive: true, once: true });
    const vis = () => { if (!document.hidden) queue(); };
    document.addEventListener('visibilitychange', vis);
    reducedMq.addEventListener('change', measure);
    document.fonts?.ready.then(() => { if (alive && section.isConnected) measure(); });
    measure();

    return () => {
      alive = false; cancelAnimationFrame(raf); io.disconnect(); near.disconnect(); ro.disconnect(); mo.disconnect(); mo2.disconnect();
      removeEventListener('scroll', onScroll); removeEventListener('resize', measure); removeEventListener('pageshow', measure);
      stage.removeEventListener('pointermove', onMove); stage.removeEventListener('pointerdown', onDown);
      stage.removeEventListener('pointerup', onUp); stage.removeEventListener('pointercancel', onUp); stage.removeEventListener('pointerleave', onLeave);
      track.removeEventListener('focusin', onFocus); video.removeEventListener('seeked', onSeeked); if (rvfc) rv.cancelVideoFrameCallback?.(rvfc);
      stage.removeEventListener('touchstart', onTouch); stage.removeEventListener('touchmove', onTouch);
      stage.removeEventListener('touchend', onTouchEnd); stage.removeEventListener('touchcancel', onTouchEnd); clearTimeout(cool);
      removeEventListener('touchstart', prime); removeEventListener('click', prime);
      document.removeEventListener('visibilitychange', vis); reducedMq.removeEventListener('change', measure);
      video.pause();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
