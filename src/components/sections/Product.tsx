'use client';
import { useEffect, useRef, useState } from 'react';
import { useM, fmt } from '@/i18n';
import { clamp, mix, ramp, isReduced, allowWebGL } from '@/experience/motion';
import { rig } from '@/experience/scooter/rig';
import type { Pose } from '@/experience/scooter/pose';
import { PRODUCT } from '@/content/jet';
import Words from '../Words';
import { track } from '@/lib/analytics';

type SpotKey = 'bar' | 'brake' | 'speed' | 'deck' | 'stand' | 'wheel';
/** âncoras no espaço do modelo (medidas no GLB: frente −x, cima +y, esquerda do condutor +z) e posição na foto de fallback (%). */
const SPOTS: { k: SpotKey; a: [number, number, number]; img: [number, number] }[] = [
  { k: 'bar', a: [-0.2, 1.13, 0], img: [52, 7] },
  { k: 'brake', a: [-0.2, 1.1, 0.24], img: [72, 4] },
  { k: 'speed', a: [-0.2, 1.03, 0], img: [55, 15] },
  { k: 'deck', a: [0.08, 0.2, 0], img: [52, 76] },
  { k: 'stand', a: [-0.03, 0.08, -0.15], img: [72, 82] },
  { k: 'wheel', a: [-0.435, 0.142, 0.06], img: [16, 66] },
];

/** Anatomia do produto: o MESMO rig 3D, agora em inspeção (arrastar gira; hotspots reais projetados do modelo). */
export default function Product() {
  const m = useM();
  const sec = useRef<HTMLElement>(null), host = useRef<HTMLDivElement>(null), spotsRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<SpotKey>('bar');
  const [use3d, setUse3d] = useState(false);
  const numbers=useRef<HTMLDListElement>(null);
  // A dedicated sticky product stage starts AFTER the continuum handoff.
  // The count is visible throughout its own scroll interval, in either direction.
  const progress=useRef(0);
  useEffect(()=>{
    const el=sec.current,list=numbers.current;if(!el||!list)return;
    const max=[PRODUCT.factoryKmh,PRODUCT.limitKmh,PRODUCT.maxKg],nodes=Array.from(list.querySelectorAll('dt'));
    let frame=0,current=0,last=0;
    const paint=(now:number)=>{frame=0;const r=el.getBoundingClientRect(),h=innerHeight, reduced=isReduced();
      const stage=el.querySelector<HTMLElement>('.gj-product__sticky')!;
      const p=reduced?1:clamp(-r.top/Math.max(1,r.height-stage.offsetHeight));
      const title=reduced?1:ramp(p,0,.20), model=reduced?1:ramp(p,.18,.31), stats=reduced?1:ramp(p,.25,.36);
      const target=reduced?1:clamp((p-.34)/.30);
      const dt=last?Math.min(40,now-last):16;last=now;
      current=reduced?1:current+(target-current)*Math.min(1,dt/135);
      if(Math.abs(current-target)<.002)current=target;
      const view=reduced?1:ramp(p,.68,.86);
      progress.current=view;
      el.style.setProperty('--product-title-in',String(title));el.style.setProperty('--product-model-in',String(model));el.style.setProperty('--product-stats-in',String(stats));el.style.setProperty('--product-3d-in',String(view));
      el.style.setProperty('--product-sweep',String(ramp(p,.03,.28)));
      nodes.forEach((n,i)=>{const v=String(Math.round(max[i]*current));if(n.textContent!==v)n.textContent=v;});
      if(host.current)host.current.inert=view<.85;
      window.dispatchEvent(new Event('gojet:product-frame'));
      if(Math.abs(current-target)>.002)frame=requestAnimationFrame(paint);else last=0;
    };
    const read=()=>{if(!frame)frame=requestAnimationFrame(paint);};
    read();addEventListener('scroll',read,{passive:true});addEventListener('resize',read);addEventListener('gojet:hero-unlocked',read);
    const obs=new MutationObserver(read);obs.observe(document.documentElement,{attributes:true,attributeFilter:['data-motion']});
    return()=>{cancelAnimationFrame(frame);obs.disconnect();removeEventListener('scroll',read);removeEventListener('resize',read);removeEventListener('gojet:hero-unlocked',read);};
  },[]);
  const yaw = useRef(Math.PI + 0.62), drag = useRef<{ x: number; y: number; yaw: number; moved: boolean; id: number } | null>(null);
  const pose = useRef<Pose | null>(null);
  useEffect(() => {
    const section = sec.current, el = host.current; if (!section || !el) return;
    let disposed = false, raf = 0;
    const want3d = allowWebGL();
    let unregister = () => {};
    const layout = () => {
      raf = 0;
      const r = el.getBoundingClientRect(), W = el.clientWidth, H = el.clientHeight;
      const onScreen = r.bottom > 0 && r.top < innerHeight;
      const sr = section.getBoundingClientRect();
      const p = isReduced() ? 1 : clamp((innerHeight - sr.top) / (innerHeight + sr.height * 0.35));
      const intro = ramp(p, 0.15, 0.7);
      // Geometry and the previously approved framing remain unchanged.
      const width = Math.min(W * 1.25, H * 1.12);
      const raw: Pose = { x: W * 0.5, y: H * 0.5, width: width * mix(0.86, 1, intro), pitch: mix(30, 12, intro), yaw: yaw.current + (1 - intro) * 0.9, distance: (1 - intro) * 900, stand: 1, light: ramp(p, 0.4, 0.8), opacity: 1 };
      const ph = rig.fitProduct(raw,W,H);
      pose.current = onScreen && (isReduced() || sr.top<=0) && progress.current>.001 ? ph : null;
      if (want3d && rig.ready) {
        rig.kick();
        const box = spotsRef.current;
        if (box) SPOTS.forEach((s, i) => {
          const q = rig.project(ph, s.a, W, H), b = box.children[i] as HTMLElement;
          b.style.transform = `translate3d(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
          b.dataset.back = String(q.front < -width * 0.06);
        });
      }
    };
    const queue = () => { if (!disposed && !raf) raf = requestAnimationFrame(layout); };
    if (want3d) { unregister = rig.register(el, () => pose.current, 5); void rig.load().then((ok) => { if (!disposed) { setUse3d(ok); queue(); } }); }
    const onDown = (e: PointerEvent) => { if ((e.target as HTMLElement).closest('button')) return; drag.current = { x: e.clientX, y: e.clientY, yaw: yaw.current, moved: false, id: e.pointerId }; };
    const onMove = (e: PointerEvent) => {
      const d = drag.current; if (!d) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.moved) { if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return; if (e.pointerType !== 'mouse' && Math.abs(dy) > Math.abs(dx)) { drag.current = null; return; } d.moved = true; el.setPointerCapture(d.id); el.dataset.dragging = 'true'; }
      yaw.current = d.yaw + dx * 0.012; queue();
    };
    const onUp = () => { if (drag.current?.moved) track('product_rotate'); drag.current = null; delete el.dataset.dragging; };
    el.addEventListener('pointerdown', onDown); el.addEventListener('pointermove', onMove); el.addEventListener('pointerup', onUp); el.addEventListener('pointercancel', onUp);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); yaw.current += e.key === 'ArrowLeft' ? -0.2 : 0.2; queue(); } };
    el.addEventListener('keydown', onKey);
    addEventListener('scroll', queue, { passive: true }); addEventListener('resize', queue); addEventListener('gojet:rig', queue); addEventListener('gojet:product-frame',queue);
    queue();
    return () => { disposed = true; cancelAnimationFrame(raf); unregister(); el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointermove', onMove); el.removeEventListener('pointerup', onUp); el.removeEventListener('pointercancel', onUp); el.removeEventListener('keydown', onKey); removeEventListener('scroll', queue); removeEventListener('resize', queue); removeEventListener('gojet:rig', queue); removeEventListener('gojet:product-frame',queue); };
  }, []);

  const vars = { kmh: PRODUCT.limitKmh, kg: PRODUCT.maxKg };
  const spot = m.product.spots[active];
  return (
    <section ref={sec} id="produto" className="gj-section gj-product" data-tone="light" aria-labelledby="produto-title">
      <div className="gj-product__sticky"><div className="gj-product__grid">
        <div className="gj-product__copy">
          <h2 id="produto-title" data-focus-target tabIndex={-1}><Words>{m.product.t1}</Words> <em><Words offset={2}>{m.product.t2}</Words></em></h2>
          <p className="gj-product__model">{m.product.model}</p>
          <dl ref={numbers} className="gj-specs">
            <div><dt>{0}</dt><dd>{m.product.spec1}</dd></div>
            <div><dt>{0}</dt><dd>{m.product.spec2}</dd></div>
            <div><dt>{0}</dt><dd>{m.product.spec3}</dd></div>
          </dl>

        </div>
        <div ref={host} className="gj-product__stage" data-rig={use3d ? '3d' : '2d'} tabIndex={0} role="group" aria-label={`${m.product.drag}. ${m.product.fallback}`}>
          {!use3d && <img className="gj-product__img" src="/product/jet-scooter.webp" alt={m.product.fallback} width={481} height={799} loading="lazy" decoding="async" />}
          <div ref={spotsRef} className="gj-spots">
            {SPOTS.map((s, i) => (
              <button key={s.k} type="button" className="gj-hot" aria-pressed={active === s.k} aria-label={fmt(m.product.spots[s.k].t, vars)}
                style={use3d ? undefined : { left: `${s.img[0]}%`, top: `${s.img[1]}%` }}
                onClick={() => { setActive(s.k); track('hotspot', { spot: s.k }); }} onMouseEnter={() => setActive(s.k)} onFocus={() => setActive(s.k)}>
                <span>{i + 1}</span>{active===s.k&&<span className="gj-hot__info" data-side={s.img[0]>55?'left':'right'}><strong>{fmt(spot.t,vars)}</strong><small>{fmt(spot.d,vars)}</small></span>}
              </button>
            ))}
          </div>
          <p className="sr-only" aria-live="polite">{fmt(spot.t,vars)}. {fmt(spot.d,vars)}. {m.product.disclaimer}</p>
        </div>
      </div></div>
    </section>
  );
}
