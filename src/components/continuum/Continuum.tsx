'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useM, fmt, fmtDate, useLang } from '@/i18n';
import { clamp, mix, ramp, isReduced, allowWebGL } from '@/experience/motion';
import { rig } from '@/experience/scooter/rig';
import { applyPoseToImage, hermite, type Pose } from '@/experience/scooter/pose';
import { NUMBERS, PRODUCT } from '@/content/jet';
import { CITIES, CITIES_AS_OF } from '@/content/cities';
import Words from '../Words';
import { paintGlobe, pick, facing, BRAZIL_VIEW, type GlobeState, type Projected } from './globe';
import { globeUi } from './globeStore';
import CityExplorer from './CityExplorer';
import { track } from '@/lib/analytics';

const CINEMA_KEYS = [[0,0,.72],[.20,.26,1.45],[.46,.56,1.05],[.68,.77,.95],[.88,.94,.7],[1,1,.55]];
/**
 * Continuum — engine SimFlyJourney adaptada. Os dois capítulos (#portal e #rotas-preview) dividem UM palco fixo,
 * UM patinete e UM caminho geométrico: entra no papel claro, curva, escurece para o globo e orbita; depois aproxima,
 * acende farol/display, gira as rodas e sai acelerando enquanto a cor se funde ao capítulo seguinte (#produto).
 */
export default function Continuum() {
  const m = useM(); const lang = useLang();
  const stage = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), rigHost = useRef<HTMLDivElement>(null), sprite = useRef<HTMLImageElement>(null);
  const track$ = useRef<SVGPathElement>(null), measure = useRef<SVGPathElement>(null), trail = useRef<SVGPathElement>(null), ahead = useRef<SVGPathElement>(null), svg = useRef<SVGSVGElement>(null);
  const copy = useRef<HTMLDivElement>(null), globeCopy = useRef<HTMLDivElement>(null), night = useRef<HTMLDivElement>(null), wordmark = useRef<HTMLDivElement>(null), optical = useRef<HTMLDivElement>(null), pearl = useRef<HTMLDivElement>(null), street = useRef<HTMLDivElement>(null);
  const pose = useRef<Pose | null>(null);
  const gs = useRef<GlobeState>({ progress: 0, angle: BRAZIL_VIEW.angle, tilt: BRAZIL_VIEW.tilt, zoom: 1, selected: -1, hover: -1, filter: null, glow: 0, ambient: 0, dark: true });
  const view = useRef({ angle: BRAZIL_VIEW.angle, tilt: BRAZIL_VIEW.tilt, zoom: 1, ta: BRAZIL_VIEW.angle, tt: BRAZIL_VIEW.tilt, tz: 1 });
  const projected = useRef<Projected[]>([]);
  const [mounted, setMounted] = useState(false);
  const [use3d, setUse3d] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!mounted) return;
    const el = stage.current, first = document.getElementById('portal'), second = document.getElementById('rotas-preview'), next = document.getElementById('produto');
    if (!el || !first || !second || !next) return;
    const d = document.documentElement;
    let raf = 0, geometry = '', length = 0, approach = 0, disposed = false, viewRaf = 0;
    const want3d = allowWebGL();
    let unregister = () => {};
    if (want3d && rigHost.current) { unregister = rig.register(rigHost.current, () => pose.current, 20); void rig.load().then((ok) => { if (!disposed) setUse3d(ok); }); }

    const configure = () => {
      const W = el.clientWidth, H = el.clientHeight, c = canvas.current, mp = measure.current, path = track$.current;
      if (!c || !mp || !path || !W || !H) return false;
      const key = [W, H, c.offsetLeft, c.offsetTop, c.clientWidth, c.clientHeight].join(':'); if (key === geometry) return true; geometry = key;
      svg.current?.setAttribute('viewBox', `0 0 ${W} ${H}`);
      const mobile = W <= 700, cx = c.offsetLeft + c.clientWidth * 0.5, cy = c.offsetTop + c.clientHeight * 0.51, R = Math.min(c.clientWidth, c.clientHeight) * 0.39;
      // mesma geometria da SimFly: aproximação horizontal → quarto de círculo tangente → órbita horária (sem cúspide)
      const rx = R * 1.13, ry = R * 1.1, ex = cx + rx, ey = cy;
      const radius = Math.min(H * 0.145, W * 0.19, ey * 0.4), tx = ex - radius, ty = ey - radius;
      const midX = tx * 0.48, midY = mobile ? ty + H * 0.035 : H * 0.76, h1 = tx * 0.22, h2 = tx * 0.2;
      const y0 = H * (mobile ? 0.74 : 0.84);
      const dd = `M ${-W * 0.16} ${y0} C ${-W * 0.015} ${y0} ${midX - h1} ${midY} ${midX} ${midY} C ${midX + h1} ${midY} ${tx - h2} ${ty} ${tx} ${ty} A ${radius} ${radius} 0 0 1 ${ex} ${ey}`;
      const all = `${dd} A ${rx} ${ry} 0 0 1 ${cx} ${cy + ry} A ${rx} ${ry} 0 0 1 ${cx - rx} ${cy} A ${rx} ${ry} 0 0 1 ${cx} ${cy - ry}`;
      mp.setAttribute('d', dd); path.setAttribute('d', all);
      [trail.current, ahead.current].forEach((n) => n?.setAttribute('d', all));
      approach = mp.getTotalLength(); length = path.getTotalLength(); return length > 0;
    };
    const alpha = (node: Element | null | undefined, a: number, y = 0) => { const n = node as HTMLElement | null; if (n) { n.style.opacity = String(a); n.style.transform = `translate3d(0,${y}px,0)`; } };
    const paint = () => { const c = canvas.current; if (!c) return; const v = view.current; Object.assign(gs.current, { angle: v.angle + (gs.current.selected < 0 && !isReduced() ? .14 * (1 - gs.current.progress) : 0), tilt: v.tilt, zoom: v.zoom }); projected.current = paintGlobe(c, gs.current); const h=el.querySelector<HTMLElement>('.gj-cont__globe-hit');if(h){const R=Math.min(c.clientWidth,c.clientHeight)*Math.min(.46,.39+(v.zoom-1)*.06);h.style.width=h.style.height=`${R*2}px`;h.style.left=`${c.offsetLeft+c.clientWidth*.5-R}px`;h.style.top=`${c.offsetTop+c.clientHeight*.51-R}px`;} };

    const draw = () => {
      raf = 0;
      const reduced = isReduced();
      const H = el.clientHeight || innerHeight, W = el.clientWidth || innerWidth;
      const a = first.getBoundingClientRect(), b = second.getBoundingClientRect(), n = next.getBoundingClientRect();
      // The fixed portal is outside main's clipping and MUST NOT paint over the locked hero.
      const unlocked = d.dataset.gjHeroUnlocked === 'true';
      const visible = unlocked && a.top < H - 0.5 && n.top > 0;
      if (!visible) {
        if(n.top<=0) second.style.background='var(--gj-paper)';
        el.style.visibility = 'hidden'; el.style.opacity = '0'; el.inert = true; el.dataset.visible = 'false'; pose.current = null;
        if (want3d) rig.kick(); else applyPoseToImage(sprite.current, null);
        if (d.dataset.gjZone === 'light' || d.dataset.gjZone === 'dark') delete d.dataset.gjZone;
        return;
      }
      if (!configure()) return;
      const p = reduced ? (b.top > 0 ? 0.44 : 1) : clamp(-a.top / Math.max(1, first.offsetHeight));
      const g = reduced ? (b.top > 0 ? 0 : 1) : clamp(-b.top / Math.max(1, second.offsetHeight - H));
      const u = clamp(1 - n.top / H), handoff = reduced ? 0 : u;
      const copyExit = 1 - ramp(handoff, 0.20, 0.65), spaceExit = 1 - ramp(handoff, 0.22, 0.67);
      const recede = reduced ? 0 : ramp(handoff,.01,.62);
      const push = ramp(handoff, 0, 0.32);
      const depart = clamp((handoff - 0.34) / 0.27), acceleration = depart * depart * depart;
      const white = ramp(handoff, 0.57, 0.84), uncover = ramp(handoff, 0.84, 1);
      const exit = reduced ? clamp(n.top / H) : 1 - uncover;
      el.style.setProperty('--world-recede', String(mix(1,.24,recede)));
      const bridging = handoff > 0;
      second.style.background = handoff>.75 ? 'var(--gj-paper)' : 'var(--gj-night)';
      if(bridging && !reduced) next.style.setProperty('--product-arrival',String(ramp(handoff,.55,1)));
      if(bridging && globeUi.get().open) globeUi.set({open:false});
      el.dataset.handoff = String(bridging);
      if (optical.current) { optical.current.style.opacity = String(ramp(handoff, 0.48, 0.66) * (1 - ramp(handoff, 0.72, 0.79)) * 0.12); optical.current.style.setProperty('--light-x', `${mix(130, 43, ramp(handoff, 0.48, 0.79))}%`); }
      if (pearl.current) pearl.current.style.opacity = String(white);
      gs.current.glow = reduced ? 0 : ramp(handoff, 0.03, 0.42);
      const entry = clamp(1 - a.top / H);
      const dark = ramp(p, 0.76, 0.985), globeAlpha = ramp(p, 0.84, 1), cityAlpha = ramp(g, 0, 0.25) * globeAlpha;
      // During the arrow descent, reveal only the part physically inside the viewport.
      // The film remains visible above it until the next chapter occupies the viewport.
      el.style.setProperty('--curtain-edge', `${Math.max(0,a.top)}px`);
      el.style.setProperty('--curtain-alpha', String(reduced ? 0 : a.top > 0 ? Math.sin(Math.PI * entry) : 0));
      el.style.clipPath = a.top > 0 ? `inset(${Math.min(H,a.top)}px 0 0 0)` : 'none';
      el.style.visibility = 'visible'; el.style.opacity = String(exit); el.inert = false; el.dataset.visible = 'true';
      if (a.top <= 1) d.dataset.gjZone = handoff >= 0.79 ? 'light' : dark > 0.55 ? 'dark' : 'light';
      else if (d.dataset.gjZone === 'light' || d.dataset.gjZone === 'dark') delete d.dataset.gjZone;
      if (night.current) night.current.style.opacity = String(dark);
      if (street.current) { street.current.style.opacity = String((1 - dark) * Math.max(ramp(p, 0, 0.08), entry * .7)); street.current.style.setProperty('--street-shift', `${-(entry * 12 + p * 155)}vw`); }
      if (wordmark.current) wordmark.current.style.opacity = '0';
      const firstCopy = reduced && b.top > 0 ? 1 : Math.max(ramp(p, 0.012, 0.115), 0.75 * ramp(1 - clamp(a.top / H), 0.35, 0.92) * (1 - ramp(p, 0.06, 0.115))) * (1 - ramp(p, 0.37, 0.47)), secondCopy = reduced ? 0 : ramp(p, 0.43, 0.55) * (1 - ramp(p, 0.76, 0.86));
      const articles = copy.current?.children; alpha(articles?.[0], firstCopy, (1 - firstCopy) * 19); alpha(articles?.[1], secondCopy, (1 - secondCopy) * 19);
      const sweep = (node: Element | undefined, t: number) => {
        (node as HTMLElement | undefined)?.style.setProperty('--copy-sweep', String(t));
      };
      sweep(articles?.[0], Math.max(ramp(p, .012, .27), entry * .24));
      sweep(articles?.[1], ramp(p, .43, .76));

      // UMA distância derivada do scroll comanda patinete, tangente, traço e giro das rodas
      const path = track$.current!;
      const approachFrac = hermite(CINEMA_KEYS, reduced ? p : .09 * entry + .91 * p);
      const entrySlope = Math.min(2.4, Math.max(0.001, ((0.55 * .91 * approach) / Math.max(1, first.offsetHeight)) * Math.max(1, second.offsetHeight - H) / Math.max(1, length - approach)));
      const orbit = clamp((entrySlope - 2) * g * g * g + (3 - 2 * entrySlope) * g * g + entrySlope * g);
      const distance = approach * approachFrac + (length - approach) * orbit;
      const t = clamp(distance / length), q = path.getPointAtLength(distance), q0 = path.getPointAtLength(Math.max(0, distance - 3)), q1 = path.getPointAtLength(Math.min(length, distance + 3));
      const heading = Math.atan2(q1.y - q0.y, q1.x - q0.x);
      const settle = ramp(g, 0.86, 1);
      const scooterAlpha = reduced && b.top <= 0 ? 0 : Math.max(ramp(p, 0.015, 0.11), .65 * ramp(entry, .35, 1));
      const shrink = ramp(p, 0.61, 1);
      const baseW = mix(Math.min(W * (W <= 700 ? 0.64 : 0.29), 510), Math.max(64, Math.min(W * 0.1, 150)), shrink) * (1 - settle * 0.08);
      const maxW = Math.min(1000, W*.72, H*.78);
      const width = mix(baseW, maxW, push);
      const x = mix(q.x, W * 0.5, push) + (W * 0.5 + width * 0.62) * acceleration;
      const y = mix(q.y, H * 0.53, push);
      // câmera: entra quase de lado (perspectiva de rua), sobe para vista superior na órbita; na aproximação final, 3/4 frontal
      const pitch = mix(mix(39, 82, ramp(p, 0.20, 0.95)), 8, push);
      const life = ramp(handoff, 0.05, 0.24);
      const yawFront = Math.PI; // 3/4: frente do patinete voltada para o leitor, à direita
      const stand = 0;
      if (scooterAlpha > 0.001) {
        const ph: Pose = { x, y, width, pitch, distance: distance + handoff * 2400, stand, light: mix(0.15, 1, life), opacity: scooterAlpha * (1 - ramp(handoff, 0.61, 0.66)) };
        if (push > 0.001) { const hy = Math.PI - Math.atan2(Math.sin(heading) / Math.max(0.25, Math.sin((pitch * Math.PI) / 180)), Math.cos(heading)); const turn=Math.atan2(Math.sin(yawFront-hy),Math.cos(yawFront-hy)); ph.yaw = hy+turn*push; if(acceleration<.001)ph.width=mix(width,rig.fitProduct({...ph,x:W*.5,y:H*.53},W,H).width,push); }
        else ph.heading = heading;
        ph.bank = 0;
        pose.current = ph;
      } else pose.current = null;
      if (want3d && !rig.failed) rig.kick(); else applyPoseToImage(sprite.current, pose.current);

      if(svg.current)svg.current.style.transform = `scale(${mix(1,.24,recede)})`;
      const lineAlpha = reduced ? 0 : Math.max(ramp(p, 0.015, 0.15), .45 * entry) * spaceExit;
      const wipe = ramp(p, 0.65, 0.88), finishWipe = ramp(p, 0.88, 1);
      const shortTail = Math.min(distance, Math.min(W, H) * 0.19);
      const remaining = p < 1 ? mix(distance, shortTail, wipe) * (1 - finishWipe) : 0;
      const orbitTail = Math.max(0, distance - approach) * (1 - ramp(g, 0.46, 1));
      const tailStart = clamp(Math.max(0, p < 1 ? distance - remaining : distance - orbitTail) / length);
      const leading = Math.min(1 - t, mix(0.045, 0.11, ramp(p, 0.42, 0.76)) * (1 - ramp(g, 0.78, 0.99)));
      const setDash = (node: SVGPathElement | null, start: number, amount: number, op: number) => { if (!node) return; node.setAttribute('stroke-dasharray', `${Math.max(0, amount) * length} ${length * 2}`); node.setAttribute('stroke-dashoffset', String(-start * length)); node.style.opacity = String(amount > 0.00001 ? op : 0); };
      setDash(trail.current, tailStart, t - tailStart, lineAlpha * mix(1, 0.66, ramp(p, 0.54, 0.91)) * (1 - ramp(g, 0.7, 1)));
      setDash(ahead.current, t, leading, lineAlpha * mix(0.18, 0.9, ramp(p, 0.43, 0.84)) * (1-ramp(g,.08,.3)));

      if (canvas.current) { canvas.current.style.opacity = String(globeAlpha * spaceExit); canvas.current.style.transform = `scale(${mix(1,.24,recede)})`; canvas.current.style.clipPath = `circle(${Math.min(canvas.current.clientWidth,canvas.current.clientHeight)*.50}px at 50% 51%)`; canvas.current.style.pointerEvents = 'none'; const target=el.querySelector<HTMLElement>('.gj-cont__globe-hit');if(target)target.style.pointerEvents=cityAlpha>.8&&!bridging?'auto':'none'; }
      if (globeCopy.current) {
        const box = globeCopy.current; box.style.opacity = String(globeAlpha * copyExit); box.style.transform = `scale(${mix(1,.24,recede)})`; box.inert = cityAlpha < 0.65 || bridging; box.style.pointerEvents = cityAlpha > 0.65 && !bridging ? 'auto' : 'none';
        const beats = [ramp(g, 0.01, 0.13), ramp(g, 0.08, 0.205), ramp(g, 0.19, 0.33), ramp(g, 0.28, 0.39)];
        box.style.setProperty('--copy-sweep', String(ramp(g, .035, .7)));
        const title = box.querySelector('h2');
        if (title) { const a = reduced ? 1 : ramp(g,.035,.115), b = reduced ? 1 : ramp(g,.075,.18); alpha(title.children[0],a,(1-a)*10); alpha(title.children[1],b,(1-b)*12); const n=reduced?1:ramp(g,.10,.38); [NUMBERS.cities,NUMBERS.states].forEach((v,i)=>{const child=title.children[i] as HTMLElement;const full=child.dataset.text||'';const value=full.replace(String(v),String(Math.round(v*n)));if(child.textContent!==value)child.textContent=value;child.setAttribute('data-count-text',value);}); }
        Array.from(box.children).forEach((child, i) => { const aa = reduced ? 1 : beats[i] ?? 1; alpha(child, aa, (1 - aa) * 15); });
      }
      gs.current.progress = reduced ? 1 : g;
      if (globeAlpha * spaceExit > 0.001) paint();
    };
    const queue = () => { if (!disposed && !raf) raf = requestAnimationFrame(draw); };

    // ── interação do globo: arrastar 360° (pan-y preservado no toque), clicar cidade, zoom por botões ──
    const c = canvas.current!;
    const hit = el.querySelector<HTMLDivElement>('.gj-cont__globe-hit')!;
    let drag: { x: number; y: number; a: number; t: number; z: number; moved: boolean; id: number; mode?: 'zoom'|'rotate' } | null = null;
    let tapAt=0, tapX=0,tapY=0;
    const inside = (e: {clientX:number;clientY:number}) => { const r=c.getBoundingClientRect(); const R=Math.min(r.width,r.height)*Math.min(.46,.39+(view.current.zoom-1)*.06);return Math.hypot(e.clientX-r.left-r.width*.5,e.clientY-r.top-r.height*.51)<=R; };
    const animateView = () => {
      viewRaf = 0;
      const v = view.current, k = isReduced() ? 1 : 0.16;
      v.angle += (v.ta - v.angle) * k; v.tilt += (v.tt - v.tilt) * k; v.zoom += (v.tz - v.zoom) * k;
      const done = Math.abs(v.ta - v.angle) < 1e-4 && Math.abs(v.tt - v.tilt) < 1e-4 && Math.abs(v.tz - v.zoom) < 1e-4;
      if (done) Object.assign(v, { angle: v.ta, tilt: v.tt, zoom: v.tz });
      paint();
      if (!done) viewRaf = requestAnimationFrame(animateView);
    };
    const kickView = () => { if (!viewRaf) viewRaf = requestAnimationFrame(animateView); };
    const focusCity = (i: number) => {
      const city = CITIES[i]; if (!city) return;
      const f = facing(city.lat, city.lon), v = view.current;
      // menor caminho angular
      let ta = f.angle; while (ta - v.angle > Math.PI) ta -= 2 * Math.PI; while (ta - v.angle < -Math.PI) ta += 2 * Math.PI;
      v.ta = ta; v.tt = f.tilt; v.tz = Math.max(v.tz, 1.65); kickView();
    };
    const onDown = (e: PointerEvent) => { if(!inside(e))return; drag = { x: e.clientX, y: e.clientY, a: view.current.ta, t: view.current.tt, z:view.current.tz, moved: false, id: e.pointerId }; };
    const onMove = (e: PointerEvent) => {
      const r = c.getBoundingClientRect();
      if (!drag && !inside(e)) { if(gs.current.hover>=0){gs.current.hover=-1;paint();}return; }
      if (!drag) { const i = pick(projected.current, e.clientX - r.left, e.clientY - r.top, 12); if (i !== gs.current.hover) { gs.current.hover = i; hit.style.cursor = i >= 0 ? 'pointer' : 'grab'; paint(); } return; }
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        drag.mode = e.pointerType !== 'mouse' && Math.abs(dy)>Math.abs(dx) ? 'zoom' : 'rotate';
        drag.moved = true; hit.setPointerCapture(drag.id); hit.dataset.dragging = 'true';
      }
      const v = view.current, R = Math.min(r.width, r.height) * 0.39;
      if(drag.mode==='zoom'){v.tz=Math.max(1,Math.min(2.4,drag.z*Math.exp(-dy*.007)));kickView();return;}
      v.ta = drag.a + dx / R; v.tt = Math.max(-1.2, Math.min(1.2, drag.t + (e.pointerType === 'mouse' ? dy / R : 0)));
      v.angle = v.ta; v.tilt = v.tt; paint();
    };
    const onUp = (e: PointerEvent) => {
      const was = drag; drag = null; delete hit.dataset.dragging;
      if (was?.moved) { track('globe_drag'); return; }
      if(!was || !inside(e))return;
      if(e.pointerType!=='mouse'){const now=performance.now();if(now-tapAt<330&&Math.hypot(e.clientX-tapX,e.clientY-tapY)<35){view.current.tz=view.current.tz>1.8?1:Math.min(2.4,view.current.tz*1.35);kickView();tapAt=0;return;}tapAt=now;tapX=e.clientX;tapY=e.clientY;}
      const r = c.getBoundingClientRect(); const i = pick(projected.current, e.clientX - r.left, e.clientY - r.top, e.pointerType === 'mouse' ? 14 : 22);
      if (i >= 0) { globeUi.set({ selected: i, open: true }); track('city_select', { city: CITIES[i].name, from: 'globe' }); }
    };
    const onCancel = () => { drag = null; delete hit.dataset.dragging; };
    const onLeave = () => { if (gs.current.hover >= 0) { gs.current.hover = -1; paint(); } };
    const onWheel=(e:WheelEvent)=>{if(!inside(e)||hit.style.pointerEvents==='none')return;e.preventDefault();const delta=e.deltaMode===1?e.deltaY*16:e.deltaY;view.current.tz=Math.max(1,Math.min(2.4,view.current.tz*Math.exp(-delta*.0014)));kickView();};
    hit.addEventListener('wheel',onWheel,{passive:false});
    hit.addEventListener('pointerdown', onDown); hit.addEventListener('pointermove', onMove); hit.addEventListener('pointerup', onUp); hit.addEventListener('pointercancel', onCancel); hit.addEventListener('pointerleave', onLeave);
    let lastZoom = globeUi.get().zoomReq, lastReset = globeUi.get().resetReq, lastSel = -1;
    const unsub = globeUi.subscribe(() => {
      const s = globeUi.get(), v = view.current;
      if (s.zoomReq !== lastZoom) { v.tz = Math.max(1, Math.min(2.4, v.tz * (s.zoomReq > lastZoom ? 1.5 : 1 / 1.5))); lastZoom = s.zoomReq; kickView(); }
      if (s.resetReq !== lastReset) { lastReset = s.resetReq; let ta = BRAZIL_VIEW.angle; while (ta - v.angle > Math.PI) ta -= 2 * Math.PI; while (ta - v.angle < -Math.PI) ta += 2 * Math.PI; Object.assign(v, { ta, tt: BRAZIL_VIEW.tilt, tz: 1 }); kickView(); }
      if (s.selected !== lastSel) { lastSel = s.selected; gs.current.selected = s.selected; if (s.selected >= 0) focusCity(s.selected); else paint(); }
      const list = s.query || s.uf ? new Set(CITIES.map((cc, i) => [cc, i] as const).filter(([cc]) => (!s.uf || cc.uf === s.uf) && (!s.query || cc.name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().includes(s.query.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()))).map(([, i]) => i)) : null;
      gs.current.filter = list; paint();
    });

    addEventListener('scroll', queue, { passive: true }); addEventListener('resize', () => { geometry = ''; queue(); });
    addEventListener('gojet:rig', queue);
    addEventListener('gojet:hero-unlocked', queue);
    const ro = new ResizeObserver(() => { geometry = ''; queue(); }); ro.observe(el);
    queue();
    return () => {
      disposed = true; cancelAnimationFrame(raf); cancelAnimationFrame(viewRaf); unregister(); unsub(); ro.disconnect();
      removeEventListener('scroll', queue); removeEventListener('gojet:rig', queue); removeEventListener('gojet:hero-unlocked', queue);
      hit.removeEventListener('wheel',onWheel);
      hit.removeEventListener('pointerdown', onDown); hit.removeEventListener('pointermove', onMove); hit.removeEventListener('pointerup', onUp); hit.removeEventListener('pointercancel', onCancel); hit.removeEventListener('pointerleave', onLeave);
      if (d.dataset.gjZone === 'light' || d.dataset.gjZone === 'dark') delete d.dataset.gjZone;
    };
  }, [mounted]);

  const asOf = fmtDate(CITIES_AS_OF, lang);
  return (
    <>
      <section id="portal" className="chapter gj-portal" data-tone="light" aria-labelledby="portal-title">
        <span id="portal-title" className="sr-only" data-focus-target tabIndex={-1}>{m.about.a1} {m.about.a2} {m.about.a3}</span>
      </section>
      <section id="rotas-preview" className="chapter gj-routes" data-tone="dark" aria-labelledby="routes-title">
        <span className="sr-only" data-focus-for="rotas-preview" />
      </section>
      {mounted && createPortal(
        <div ref={stage} className="gj-cont" data-visible="false" aria-label={m.nav.cidades} role="region">
          <div className="gj-cont__paper" aria-hidden="true" />
          <div ref={street} className="gj-cont__street" aria-hidden="true"><i /><i /><i /></div>
          <div ref={night} className="gj-cont__night" aria-hidden="true" />
          <div ref={wordmark} className="gj-cont__wordmark" aria-hidden="true">GOJET</div>
          <div ref={copy} className="gj-cont__copy">
            <article><h2><Words>{m.about.a1}</Words><br /><Words>{m.about.a2}</Words> <em><Words>{m.about.a3}</Words></em></h2><p>{fmt(m.about.ap, { factory: PRODUCT.factoryKmh, kmh: PRODUCT.limitKmh })}</p></article>
            <article><h2><Words>{m.about.b1}</Words><br /><Words>{m.about.b2}</Words> <em><Words>{m.about.b3}</Words></em></h2><p>{m.about.bp}</p></article>
          </div>
          <canvas ref={canvas} className="gj-cont__globe" role="img" aria-label={fmt(m.routes.globe, { n: NUMBERS.cities })} />
          <div className="gj-cont__globe-hit" aria-hidden="true" />
          <svg ref={svg} className="gj-cont__path" aria-hidden="true" preserveAspectRatio="none">
            <path ref={measure} fill="none" stroke="none" />
            <path ref={track$} fill="none" stroke="none" />
            <path ref={trail} className="gj-cont__trail" fill="none" />
            <path ref={ahead} className="gj-cont__ahead" fill="none" />
          </svg>
          <div ref={rigHost} className="gj-cont__rig" aria-hidden="true">{!use3d && <img ref={sprite} className="gj-sprite" src="/product/jet-top-68.webp" alt="" decoding="async" />}</div>
          <div ref={globeCopy} className="gj-cont__routes">
            <h2 id="routes-title"><span className="gj-routes-title-auto" data-text={fmt(m.routes.t2,{n:NUMBERS.cities})}>{fmt(m.routes.t2,{n:Math.round(NUMBERS.cities)})}</span><em className="gj-routes-title-serif" data-text={fmt(m.routes.t3,{u:NUMBERS.states})}>{fmt(m.routes.t3,{u:NUMBERS.states})}</em></h2>
            <p className="gj-cont__lede">{m.routes.p}</p>
            <CityExplorer />
            <p className="gj-cont__note">{fmt(m.routes.note, { date: asOf })} <span>{m.routes.live}</span></p>
          </div>
          <div ref={optical} className="gj-cont__optical" aria-hidden="true" />
          <div ref={pearl} className="gj-cont__pearl" aria-hidden="true" />
          <div className="gj-cont__curtain" aria-hidden="true" />
        </div>, document.body)}
    </>
  );
}
