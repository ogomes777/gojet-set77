'use client';
import {guideHref} from '@/content/guides';
import {useEffect,useRef,useState} from 'react';
import {useM,fmt,fmtDate,fmtNum,useLang} from '@/i18n';
import {PRICE,PROMO,promoActive} from '@/content/jet';
import {clamp,ramp,isReduced} from '@/experience/motion';
import Words from '../Words';
import {track} from '@/lib/analytics';

export default function Price(){
 const m=useM(),lang=useLang(),section=useRef<HTMLElement>(null),stage=useRef<HTMLDivElement>(null),ticket=useRef<HTMLDivElement>(null),links=useRef<HTMLParagraphElement>(null),value=useRef<HTMLSpanElement>(null), discount=useRef<HTMLSpanElement>(null),info=useRef<HTMLDialogElement>(null);
 const infoLabel=({pt:'Sobre o preço',en:'About pricing',es:'Sobre el precio',it:'Informazioni sul prezzo',fr:'À propos du prix',de:'Zum Preis',ja:'料金について',zh:'关于价格',ko:'요금 안내',ru:'О стоимости'} as Record<string,string>)[lang] ?? 'About pricing';
 const [active,setActive]=useState(true),[state,setState]=useState<'idle'|'ok'|'fail'>('idle');
 const [blur,setBlur]=useState(false),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const price=fmtNum(PRICE.fromPerMinute,lang,{style:'currency',currency:'BRL'});
 const checked=fmtDate(PROMO.checkedAt,lang);
 useEffect(()=>{setActive(promoActive());},[]);
 useEffect(()=>{if(state==='idle')return;const t=setTimeout(()=>setState('idle'),4200);return()=>clearTimeout(t);},[state]);
 useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);
 const pulse=()=>{if(isReduced()||!active)return;setBlur(true);if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(()=>setBlur(false),420);};
 const clear=()=>{if(timer.current)clearTimeout(timer.current);setBlur(false);};
 const copy=async()=>{clear();try{if(!navigator.clipboard?.writeText)throw new Error('clipboard');await navigator.clipboard.writeText(PROMO.code);setState('ok');track('promo_copy');}catch{setState('fail');}};
 useEffect(()=>{
  const el=section.current,st=stage.current,tk=ticket.current; if(!el||!st||!tk)return;
  let raf=0, current=0, discountCurrent=0,last=0;
  const write=(name:string,n:number)=>el.style.setProperty('--price-'+name,String(n));
  const draw=(now:number)=>{raf=0;const r=el.getBoundingClientRect(),h=innerHeight,reduced=isReduced();
    const pinned=getComputedStyle(st).position==='sticky';
    const p=reduced?1:pinned?clamp((h*.24-r.top)/(Math.max(1,r.height-st.offsetHeight)+h*.24)):clamp((h-r.top)/(h*.95));
    const coupon=reduced?1:ramp(p,.015,.25);
    const title=reduced?1:ramp(p,.28,.43), first=reduced?1:ramp(p,.29,.49), second=reduced?1:ramp(p,.38,.58);
    const from=reduced?1:ramp(p,.43,.59), details=reduced?1:ramp(p,.76,.91);
    write('title',title);write('sweep-a',first);write('sweep-b',second);write('from',from);write('details',details);write('ticket',coupon);
    const target=reduced?1:ramp(p,.49,.75),dt=last?Math.min(40,now-last):16;last=now;
    current=reduced?1:current+(target-current)*Math.min(1,dt/240);
    if(Math.abs(current-target)<.002)current=target;
    if(value.current){const v=fmtNum(Math.round(PRICE.fromPerMinute*current*100)/100,lang,{style:'currency',currency:'BRL'});value.current.textContent=v;}
    write('value-glow',reduced?1:ramp(p,.52,.76));
    const discountTarget=reduced?1:ramp(p,.08,.36);
    discountCurrent=reduced?1:discountCurrent+(discountTarget-discountCurrent)*Math.min(1,dt/300);
    if(Math.abs(discountCurrent-discountTarget)<.002)discountCurrent=discountTarget;
    if(discount.current){const v=fmtNum(Math.round(PROMO.percent*discountCurrent),lang);if(discount.current.textContent!==v)discount.current.textContent=v;}
    write('discount-glow',reduced?0:ramp(discountCurrent,.15,.9));
    if(Math.abs(current-target)>.002||Math.abs(discountCurrent-discountTarget)>.002)raf=requestAnimationFrame(draw);else last=0;
  };
  const queue=()=>{if(!raf)raf=requestAnimationFrame(draw);};queue();addEventListener('scroll',queue,{passive:true});addEventListener('resize',queue);addEventListener('gojet:hero-unlocked',queue);
  const obs=new MutationObserver(queue);obs.observe(document.documentElement,{attributes:true,attributeFilter:['data-motion']});
  const mq=matchMedia('(prefers-reduced-motion: reduce)');mq.addEventListener('change',queue);
  return()=>{cancelAnimationFrame(raf);removeEventListener('scroll',queue);removeEventListener('resize',queue);removeEventListener('gojet:hero-unlocked',queue);obs.disconnect();mq.removeEventListener('change',queue);};
 },[lang]);
 useEffect(()=>{
  const el=section.current,tk=ticket.current,ls=links.current;if(!el||!tk||!ls)return;
  let frame=0,x=0,y=0,inside=false;
  const reset=()=>{tk.style.setProperty('--ticket-rx','0deg');tk.style.setProperty('--ticket-ry','0deg');tk.style.setProperty('--ticket-x','50%');tk.style.setProperty('--ticket-y','50%');tk.dataset.live='false';ls.querySelectorAll<HTMLElement>('.gj-link').forEach(a=>{a.style.removeProperty('--link-x');a.style.removeProperty('--link-y');a.style.removeProperty('--link-life');});};
  const draw=()=>{frame=0;if(!inside||isReduced()){reset();return;}
   const r=tk.getBoundingClientRect(),dx=clamp((x-r.left)/Math.max(1,r.width)),dy=clamp((y-r.top)/Math.max(1,r.height)),hit=x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;
   tk.style.setProperty('--ticket-rx',hit?`${(0.5-dy)*5}deg`:'0deg');tk.style.setProperty('--ticket-ry',hit?`${(dx-.5)*6}deg`:'0deg');tk.style.setProperty('--ticket-x',`${dx*100}%`);tk.style.setProperty('--ticket-y',`${dy*100}%`);tk.dataset.live=String(hit);
   ls.querySelectorAll<HTMLElement>('.gj-link').forEach(a=>{const b=a.getBoundingClientRect(),dx=x-b.left-b.width/2,dy=y-b.top-b.height/2,k=Math.max(0,1-Math.hypot(Math.max(0,Math.abs(dx)-b.width/2),dy)/95);a.style.setProperty('--link-x',`${Math.max(-3,Math.min(3,dx*.035*k))}px`);a.style.setProperty('--link-y',`${-3*k}px`);a.style.setProperty('--link-life',String(k));});
  };
  const move=(e:PointerEvent)=>{inside=true;x=e.clientX;y=e.clientY;if(!frame)frame=requestAnimationFrame(draw);};
  const leave=()=>{inside=false;reset();};
  el.addEventListener('pointermove',move,{passive:true});el.addEventListener('pointerdown',move,{passive:true});el.addEventListener('pointerleave',leave);el.addEventListener('pointercancel',leave);el.addEventListener('pointerup',leave);
  return()=>{cancelAnimationFrame(frame);el.removeEventListener('pointermove',move);el.removeEventListener('pointerdown',move);el.removeEventListener('pointerleave',leave);el.removeEventListener('pointercancel',leave);el.removeEventListener('pointerup',leave);reset();};
 },[]);
 useEffect(()=>{
  const el=ticket.current;if(!el)return;
  let visible=false;
  const sync=()=>{el.dataset.attention=String(visible&&!document.hidden);};
  const io=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting&&entry.intersectionRatio>=.35;sync();},{threshold:[0,.35]});
  io.observe(el);document.addEventListener('visibilitychange',sync);
  return()=>{io.disconnect();document.removeEventListener('visibilitychange',sync);delete el.dataset.attention;};
 },[]);
 const parts=m.price.from.split('{price}');
 return <section ref={section} id="preco" className="gj-section gj-price gj-price-cinema" data-tone="light" aria-labelledby="preco-title">
  <div ref={stage} className="gj-price__sticky"><div className="gj-price__grid">
   <div className="gj-price__copy">
    <h2 id="preco-title" data-focus-target tabIndex={-1}><span className="gj-price__title-a"><Words>{m.price.t1}</Words></span> <em className="gj-price__title-b"><Words offset={1}>{m.price.t2}</Words></em></h2>
    <p className="gj-price__from" aria-label={fmt(m.price.from,{price})}><span aria-hidden="true">{parts[0]}<span ref={value} className="gj-price__value">{price}</span>{parts.slice(1).join('{price}')}</span></p>
   </div>
   <div ref={ticket} id="cupom" className="gj-promo gj-ticket" onPointerEnter={e=>{if(e.pointerType==='mouse')pulse();}} onPointerDown={pulse} onPointerLeave={clear} onPointerCancel={clear}>
    <div className="gj-ticket__surface">
     {active?<div className="gj-ticket__print"><div className="gj-ticket__shine" aria-hidden="true"/>
      <div className="gj-ticket__main">
       <div className="gj-ticket__top"><p className="gj-promo__badge">{fmt(m.promo.badge,{pct:PROMO.percent})}</p></div>
       <div className="gj-ticket__body"><h3>{m.promo.t}</h3>
        <div className="gj-promo__code"><code aria-label={PROMO.code} data-blur={blur}>{PROMO.code}</code><a className="gj-ticket__verified" href={PROMO.page} target="_blank" rel="noopener noreferrer" aria-label={fmt(m.promo.checked,{date:checked})+' '+m.promo.page} title={fmt(m.promo.checked,{date:checked})}><svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path className="gj-ticket__verified-shape" d="M16 2.5 20 5.3 24.8 5.7 26.5 10.2 30 13.7 28.5 18.4 29 23.2 24.6 25.5 21.8 29.3 16 28 10.2 29.3 7.4 25.5 3 23.2 3.5 18.4 2 13.7 5.5 10.2 7.2 5.7 12 5.3Z"/><path className="gj-ticket__verified-check" d="m10 16 4 4 8-9"/></svg></a></div>
        <div className="gj-ticket__terms"><p>{fmt(m.promo.terms,{code:PROMO.code,pct:PROMO.percent,rides:PROMO.rides,cap:PROMO.capBRL,days:PROMO.days,acts:fmtNum(PROMO.activations,lang)})}</p><p className="gj-fine">{m.promo.how}</p><p className="gj-fine">{fmt(m.promo.checked,{date:checked})} <a className="gj-link" href={guideHref(PROMO.page)} target="_blank" rel="noopener noreferrer">{m.promo.page} ↗</a></p></div>
       </div>
      </div>
      <div className="gj-ticket__stub">
       <div className="gj-ticket__stubhead" aria-hidden="true">GO<span>JET</span></div>
       <div className="gj-ticket__stubbody">
        <div className="gj-ticket__discount" aria-hidden="true"><span ref={discount} className="gj-ticket__discount-value">{fmtNum(PROMO.percent,lang)}</span><span>%</span><small>OFF</small></div>
        <button type="button" className="gj-btn gj-btn--solid gj-ticket__copy" data-copy-state={state} onClick={copy} onPointerMove={e=>{if(isReduced())return;const b=e.currentTarget.getBoundingClientRect();e.currentTarget.style.setProperty('--cta-x',`${clamp((e.clientX-b.left)/Math.max(1,b.width))*100}%`);e.currentTarget.style.setProperty('--cta-y',`${clamp((e.clientY-b.top)/Math.max(1,b.height))*100}%`);}} onPointerLeave={e=>{e.currentTarget.style.removeProperty('--cta-x');e.currentTarget.style.removeProperty('--cta-y');}} onPointerCancel={e=>{e.currentTarget.style.removeProperty('--cta-x');e.currentTarget.style.removeProperty('--cta-y');}}>
         <span className="gj-ticket__copy-light" aria-hidden="true"/>
         <span className="gj-ticket__copy-content"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{state==='ok'?<path d="m5 12 4 4L19 6"/>:<><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></>}</svg><span>{state==='ok'?m.promo.copied:m.promo.copy}</span></span>
        </button>
        <p className="gj-promo__status" role="status" data-state={state}>{state==='ok'?m.promo.copied:state==='fail'?m.promo.copyFail:''}</p>
       </div>
      </div>
     </div>:<div className="gj-ticket__body"><h3>{m.promo.t}</h3><p>{m.promo.ended}</p><a className="gj-btn gj-btn--solid" href={guideHref(PROMO.page)} target="_blank" rel="noopener noreferrer">{m.promo.page} ↗</a></div>}
    </div>
   </div>
   <div className="gj-price__details">
    <p ref={links} className="gj-links"><button type="button" className="gj-link gj-price__info-link" aria-haspopup="dialog" aria-controls="gj-price-info" onClick={()=>info.current?.showModal()}>{infoLabel} ↗</button> <a className="gj-link" href={guideHref(PRICE.page)} target="_blank" rel="noopener noreferrer">{m.price.page} ↗</a> <a className="gj-link" href={guideHref(PRICE.plus)} target="_blank" rel="noopener noreferrer">{m.price.plus} ↗</a></p>
   </div>
  </div></div>
  <dialog ref={info} id="gj-price-info" className="gj-guide-dialog gj-price__info-dialog" aria-labelledby="gj-price-info-title"><header><h3 id="gj-price-info-title">{infoLabel}</h3><button type="button" aria-label={m.header.close} onClick={()=>info.current?.close()}>×</button></header><div className="gj-price__info-copy"><p className="gj-fine">{fmt(m.price.fromNote,{date:fmtDate(PRICE.asOf,lang,{month:'long',year:'numeric'})})}</p><p className="gj-lede">{m.price.p}</p><p className="gj-fine">{m.price.packages}</p></div></dialog>
 </section>;
}
