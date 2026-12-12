'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { gameCopy } from '@/game/copy';
import '@/styles/product-flow.css';
import { useM, useLang, fmt } from '@/i18n';
import { clamp, mix, ramp, isReduced, allowWebGL } from '@/experience/motion';
import { rig } from '@/experience/scooter/rig';
import type { Pose } from '@/experience/scooter/pose';
import { APP, PRODUCT } from '@/content/jet';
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
  const m = useM(), lang = useLang();
  const flow = gameCopy(lang);
  const qrHint = {
    pt: ['Aponte a câmera para instalar o Go JET.', 'Para alugar, escaneie o QR físico no guidão pelo app.'],
    en: ['Point your camera here to install Go JET.', 'To rent, scan the physical handlebar QR in the app.'],
    es: ['Apunta la cámara aquí para instalar Go JET.', 'Para alquilar, escanea el QR físico del manillar en la app.'],
    it: ['Inquadra il codice per installare Go JET.', 'Per noleggiare, scansiona il QR fisico sul manubrio nell’app.'],
    fr: ['Scannez ce code pour installer Go JET.', 'Pour louer, scannez le QR physique du guidon dans l’application.'],
    de: ['Scanne diesen Code, um Go JET zu installieren.', 'Zum Mieten den QR-Code am Lenker in der App scannen.'],
    ja: ['カメラを向けてGo JETをインストール。', 'レンタル時はアプリでハンドルのQRコードを読み取ります。'],
    zh: ['扫描此二维码安装 Go JET。', '租车时，请使用应用扫描车把上的实体二维码。'],
    ko: ['카메라로 스캔하여 Go JET를 설치하세요.', '대여하려면 앱에서 핸들의 실제 QR 코드를 스캔하세요.'],
  }[lang];
  const sec = useRef<HTMLElement>(null), host = useRef<HTMLDivElement>(null), spotsRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<SpotKey | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [detail, setDetail] = useState<Exclude<SpotKey,'bar'> | null>(null);
  const qrClose = useRef<HTMLButtonElement>(null);
  const qrTrigger = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (!qrOpen) return; qrClose.current?.focus({preventScroll:true}); const key = (e: KeyboardEvent) => { if(e.key==='Escape'){setQrOpen(false);qrTrigger.current?.focus({preventScroll:true});} }; window.addEventListener('keydown',key); return () => window.removeEventListener('keydown',key); }, [qrOpen]);
  const [use3d, setUse3d] = useState(false);
  const numbers=useRef<HTMLDListElement>(null), flowLink=useRef<HTMLAnchorElement>(null);
  // A dedicated sticky product stage starts AFTER the continuum handoff.
  // The count is visible throughout its own scroll interval, in either direction.
  const progress=useRef(0), inspection=useRef(0), travel=useRef(0);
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
      const view=reduced?1:ramp(p,.66,.73);
      progress.current=view; travel.current=reduced?1:ramp(p,.68,.87); inspection.current=reduced?1:ramp(p,.87,.91);
      el.style.setProperty('--product-copy-exit',String(reduced?1:1-ramp(p,.72,.84)));
      el.style.setProperty('--product-inspect',String(inspection.current));
      // Visual reveal is independent of the parked/interactive threshold.
      const controls=reduced?1:ramp(p,.87,.93);
      el.style.setProperty('--product-controls',String(controls));
      // Fade during the physical departure of the sticky stage, not the clamped
      // inspection timeline. The bottom-left marker stays legible until it fades.
      const markerExit=reduced?0:1-(1-ramp(p,.955,1)*.72)*(1-ramp(1-r.bottom/Math.max(1,stage.offsetHeight),0,.045));
      el.style.setProperty('--product-rotation-alpha',String(controls*(1-markerExit)));
      el.dataset.controlsVisible=String(controls>.001);
      el.dataset.inspect=String(inspection.current>.99);
      if(flowLink.current)flowLink.current.inert=inspection.current<.99;
      if(inspection.current<.99){setActive(null);setQrOpen(false);setDetail(null);}
      el.style.setProperty('--product-title-in',String(title));el.style.setProperty('--product-model-in',String(model));el.style.setProperty('--product-stats-in',String(stats));el.style.setProperty('--product-3d-in',String(view));
      el.style.setProperty('--product-sweep',String(ramp(p,.03,.28)));
      nodes.forEach((n,i)=>{const v=String(Math.round(max[i]*current));if(n.textContent!==v)n.textContent=v;});
      if(host.current)host.current.inert=inspection.current<.99;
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
      const t=travel.current, inspect=inspection.current;
      const width=Math.min(W*.57,H*1.03,880);
      const raw:Pose={x:W*.5,y:H*.51,width,pitch:12,yaw:yaw.current,stand:1,light:1,distance:0,opacity:1};
      const parked=rig.fitProduct(raw,W,H);
      const rollingYaw=0; // front of the scooter points toward its leftward travel
      const yawDelta=Math.atan2(Math.sin(yaw.current-rollingYaw),Math.cos(yaw.current-rollingYaw));
      const ph:Pose={...parked,x:mix(W*.86,W*.5,t),y:H*mix(.73,.51,t),width:parked.width*mix(.36,1,t),yaw:rollingYaw+yawDelta*ramp(t,.65,1),pitch:mix(17,12,t),distance:Math.min(W,H)*1.4*t,stand:ramp(t,.90,1),light:1,opacity:progress.current};
      if(inspect>.99){ph.x=parked.x;ph.y=parked.y;ph.width=parked.width;ph.yaw=parked.yaw;ph.pitch=parked.pitch;}
      el.style.setProperty('--arrival-x',`${ph.x}px`);el.style.setProperty('--arrival-y',`${ph.y}px`);el.style.setProperty('--arrival-scale',String(mix(.36,1,t)));
      el.style.setProperty('--arrival-trail',String(progress.current*(1-ramp(t,.65,.98))));
      pose.current = onScreen && (isReduced() || sr.top<=0) && progress.current>.001 ? ph : null;
      if (want3d && rig.ready) {
        rig.kick();
        const box = spotsRef.current;
        if (box) SPOTS.forEach((s, i) => {
          const q = rig.project(ph, s.a, W, H), b = box.children[i] as HTMLElement;
          b.style.transform = `translate3d(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
          b.dataset.back = String(q.front < -width * 0.06); b.dataset.side=q.x>W*.5?'right':'left';
          b.style.setProperty('--hot-line',`${Math.max(12,Math.min(W*.09,(q.x>W*.5?W-q.x:q.x)*.25))}px`);
        });
      }
    };
    const queue = () => { if (!disposed && !raf) raf = requestAnimationFrame(layout); };
    if (want3d) { unregister = rig.register(el, () => pose.current, 5); void rig.load().then((ok) => { if (!disposed) { setUse3d(ok); queue(); } }); }
    const onDown = (e: PointerEvent) => { if ((e.target as HTMLElement).closest('button,a,.gj-product-qr,.gj-product-detail')) return; setActive(null); setQrOpen(false); setDetail(null); if(inspection.current<.99)return; drag.current = { x: e.clientX, y: e.clientY, yaw: yaw.current, moved: false, id: e.pointerId }; };
    const onMove = (e: PointerEvent) => {
      const d = drag.current; if (!d) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.moved) { if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return; if (e.pointerType !== 'mouse' && Math.abs(dy) > Math.abs(dx)) { drag.current = null; return; } d.moved = true; el.setPointerCapture(d.id); el.dataset.dragging = 'true'; }
      yaw.current = d.yaw + dx * 0.012; queue();
    };
    const onUp = () => { if (drag.current?.moved) track('product_rotate'); drag.current = null; delete el.dataset.dragging; };
    el.addEventListener('pointerdown', onDown); el.addEventListener('pointermove', onMove); el.addEventListener('pointerup', onUp); el.addEventListener('pointercancel', onUp);
    const onKey = (e: KeyboardEvent) => { if(e.key==='Escape'){setDetail(null);setActive(null);} if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); yaw.current += e.key === 'ArrowLeft' ? -0.2 : 0.2; queue(); } };
    el.addEventListener('keydown', onKey);
    addEventListener('scroll', queue, { passive: true }); addEventListener('resize', queue); addEventListener('gojet:rig', queue); addEventListener('gojet:product-frame',queue);
    queue();
    return () => { disposed = true; cancelAnimationFrame(raf); unregister(); el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointermove', onMove); el.removeEventListener('pointerup', onUp); el.removeEventListener('pointercancel', onUp); el.removeEventListener('keydown', onKey); removeEventListener('scroll', queue); removeEventListener('resize', queue); removeEventListener('gojet:rig', queue); removeEventListener('gojet:product-frame',queue); };
  }, []);

  const vars = { kmh: PRODUCT.limitKmh, kg: PRODUCT.maxKg };
  const spot = active ? m.product.spots[active] : null;
  return (
    <section ref={sec} id="produto" className="gj-section gj-product" data-tone="light" aria-labelledby="produto-title">
      <span id="entre-no-flow" className="gj-product-flow-anchor" aria-hidden="true" />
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
        <section ref={host} id="produto-3d" className="gj-product__stage" data-rig={use3d ? '3d' : '2d'} tabIndex={0} role="group" aria-label={`${m.product.drag}. ${m.product.fallback}`}>
          {!use3d && <img className="gj-product__img" src="/product/jet-scooter.webp" alt={m.product.fallback} width={481} height={799} loading="lazy" decoding="async" />}
          <div className="gj-product__arrival-trail" aria-hidden="true"/>
          {use3d&&<div className="gj-product__rotation-mark" role="img" aria-label={m.product.drag}><svg viewBox="0 0 64 44" width="64" height="44" fill="none" aria-hidden="true"><path d="M15 15C4 17 2 24 8 30c9 9 39 9 48 0 6-6 4-13-7-15" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round"/><path d="m8 20 7-5-8-2m49 12-1 6-7-1" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round"/><text x="32" y="24" textAnchor="middle" fill="currentColor" fontSize="13" fontWeight="500">360°</text></svg></div>}
          <div ref={spotsRef} className="gj-spots">
            {SPOTS.map((s, i) => (
              <button key={s.k} ref={s.k==='bar'?qrTrigger:undefined} type="button" className="gj-hot" aria-expanded={s.k==='bar'?qrOpen:detail===s.k} aria-controls={s.k==='bar'&&qrOpen?'product-app-qr':undefined} aria-pressed={detail ? detail===s.k : qrOpen ? s.k==='bar' : active===s.k} aria-label={fmt(m.product.spots[s.k].t, vars)}
                data-side={s.img[0]>55?"right":"left"} style={use3d ? undefined : { left: `${s.img[0]}%`, top: `${s.img[1]}%` }}
                onClick={(e) => { if(s.k==='bar'){setDetail(null);setQrOpen(v=>!v);setActive(null);track('hotspot',{spot:s.k});return;} setQrOpen(false);setDetail(v=>v===s.k?null:s.k as Exclude<SpotKey,'bar'>);setActive(null); track('hotspot', { spot: s.k }); }} onPointerEnter={e=>{if(e.pointerType==='mouse'&&!qrOpen&&!detail)setActive(s.k);}} onPointerLeave={e=>{if(e.pointerType==='mouse')setActive(v=>v===s.k?null:v);}} onFocus={()=>{if(document.activeElement?.matches(':focus-visible'))setActive(s.k);}} onBlur={()=>setActive(v=>v===s.k?null:v)}>
                <span>{i + 1}</span><span className="gj-hot__callout" aria-hidden="true"><i/><span className="gj-hot__label"><strong>{fmt(m.product.spots[s.k].t,vars)}</strong><small>{fmt(m.product.spots[s.k].d,vars)}</small>{s.k==='bar'&&!qrOpen&&<><img className="gj-hot__qr-preview" src="/product/gojet-app-qr.svg" alt="" width={88} height={88}/><small className="gj-hot__qr-hint">{m.header.download} ↗</small></>}</span></span>
              </button>
            ))}
          </div>
          {qrOpen && <aside id="product-app-qr" className="gj-product-qr" role="region" aria-label={m.header.download} onPointerDown={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight')e.stopPropagation();}}>
            <button ref={qrClose} type="button" className="gj-product-qr__close" aria-label={m.header.close} onClick={()=>{setQrOpen(false);qrTrigger.current?.focus({preventScroll:true});}}>×</button>
            <a href={APP.page} target="_blank" rel="noopener noreferrer" className="gj-product-qr__code" aria-label={m.header.download}><img src="/product/gojet-app-qr.svg" width={180} height={180} alt="QR — Go JET" /></a>
            <div className="gj-product-qr__copy"><strong>{m.header.download}</strong><p>{qrHint[0]}</p><div className="gj-product-qr__stores"><a href={APP.ios} target="_blank" rel="noopener noreferrer">App Store ↗</a><a href={APP.android} target="_blank" rel="noopener noreferrer">Google Play ↗</a></div><small>{qrHint[1]}</small></div>
          </aside>}
          {detail && <aside className="gj-product-detail" role="region" aria-label={fmt(m.product.spots[detail].t,vars)} key={detail}>
            <button className="gj-product-qr__close" type="button" aria-label={m.header.close} onClick={()=>{setDetail(null);setActive(null);}}>×</button>
            <svg viewBox="0 0 240 120" className="gj-product-detail__art" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              {detail==='brake'&&<><path d="M24 43h192M120 43v56" strokeWidth="11"/><path d="M26 56q17 25 76 12" stroke="#4ca8ff" strokeWidth="5"/><path d="m49 81-14-9 15-4" stroke="#4ca8ff"/></>}
              {detail==='speed'&&<><path d="M60 88a60 60 0 0 1 120 0" opacity=".2" strokeWidth="5"/><path d="M60 88a60 60 0 0 1 101-44" stroke="#4ca8ff" strokeWidth="5"/><text x="120" y="80" fill="currentColor" stroke="none" fontSize="44" textAnchor="middle">{PRODUCT.limitKmh}</text><text x="120" y="101" fill="currentColor" stroke="none" fontSize="12" textAnchor="middle">km/h</text></>}
              {detail==='deck'&&<><path d="M32 88h176M190 86V23l-20-7h40" strokeWidth="6" stroke="#4ca8ff"/><circle cx="50" cy="99" r="13"/><circle cx="190" cy="99" r="13"/><circle cx="116" cy="20" r="10"/><path d="m116 34 1 27-14 25m14-25 14 25m-15-48 42 9 18-15" strokeWidth="4"/></>}
              {detail==='stand'&&<><path d="M26 51h188" strokeWidth="11" stroke="#4ca8ff"/><circle cx="44" cy="76" r="23"/><circle cx="196" cy="76" r="23"/><path d="m110 60 25 39h15" strokeWidth="5"/><path d="M100 76q-10 23 13 25m-12-10 12 10-14 3" stroke="#4ca8ff"/></>}
              {detail==='wheel'&&<><circle cx="120" cy="60" r="47" strokeWidth="9"/><g className="gj-product-detail__wheel"><circle cx="120" cy="60" r="34" stroke="#4ca8ff" strokeWidth="5"/>{Array.from({length:6},(_,i)=><path key={i} d="M120 60V26" transform={'rotate('+i*60+' 120 60)'} stroke="#4ca8ff" strokeWidth="3"/>)}<circle cx="120" cy="60" r="8" fill="#2059ac"/></g></>}
            </svg>
            <h3>{fmt(m.product.spots[detail].t,vars)}</h3><p>{fmt(m.product.spots[detail].d,vars)}</p>
          </aside>}
          <p className="sr-only" aria-live="polite">{spot?`${fmt(spot.t,vars)}. ${fmt(spot.d,vars)}.`:""} {m.product.disclaimer}</p>
        </section>
        <Link ref={flowLink} href="/play" prefetch={false} className="gj-product-flow">
          <span className="gj-product-flow__label">
            <strong>{lang === 'pt' ? 'Entre no Flow' : flow.title}</strong>
            <small>{flow.flow}</small>
          </span>
          <span className="gj-product-flow__icon" aria-hidden="true">▶</span>
        </Link>
      </div></div>
    </section>
  );
}
