'use client';
import { useEffect, useRef } from 'react';
import { useM, useLang } from '@/i18n';
import { clamp, ramp, isReduced } from '@/experience/motion';
import Words from '../Words';
import VideoPlayer from './VideoPlayer';

export default function HowTo() {
  const m=useM(), lang=useLang();
  const moreInfo={pt:'mais infos',en:'more info',es:'más info',it:'più info',fr:'plus d’infos',de:'mehr Infos',ja:'詳細',zh:'更多信息',ko:'더 알아보기'}[lang];
  const section=useRef<HTMLElement>(null), steps=useRef<HTMLOListElement>(null), guide=useRef<HTMLDialogElement>(null);
  const head=useRef<HTMLElement>(null), film=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    let frame=0, last='';
    const draw=()=>{frame=0;const el=section.current,list=steps.current,stage=el?.querySelector<HTMLElement>('.gj-howto__sticky');if(!el||!list||!stage||!head.current||!film.current)return;
      const r=el.getBoundingClientRect(), reduced=isReduced();
      const span=Math.max(1,r.height-stage.offsetHeight);
      const p=clamp(-r.top/span);
      const title=reduced?1:ramp(p,0,.10)*(1-ramp(p,.16,.29));
      const night=reduced?0:ramp(p,.90,1);
      // The final instruction and the playing film leave together over a
      // wider scroll interval. Reversing scroll restores the same frame of the reveal.
      const exit=reduced?0:ramp(p,.90,1);
      const video=reduced?1:ramp(p,.29,.38)*(1-exit);
      const t=clamp((p-.39)/.51)*4;
      const active=Math.min(3,Math.floor(t));
      const phase=reduced?'all':p<.29?'title':p>=.998?'exit':'film';
      const number=head.current.querySelector<HTMLElement>('[data-howto-number]');if(number)number.textContent=String(reduced?4:Math.round(4*ramp(p,0,.15)));
      head.current.style.opacity=String(title);head.current.style.transform=reduced?'none':`translateY(${(1-title)*-18}px)`;
      film.current.style.opacity=String(video);film.current.style.transform=reduced?'none':`translateY(calc(${(1-ramp(p,.29,.38))*20}px - ${exit*4}svh))`;
      film.current.inert=!reduced&&video<.75;
      Array.from(list.children).forEach((node,i)=>{const li=node as HTMLElement;const f=reduced?1:clamp(t-i);
        const visible=reduced?1:i===active?ramp(p,.38,.42)*ramp(f,0,.18)*(i===3?1:1-ramp(f,.65,1)):0;
        li.style.setProperty('--step-progress',String(f));li.style.setProperty('--step-alpha',String(visible));
        li.setAttribute('aria-hidden',String(!reduced&&i!==active));
      });
      el.style.setProperty('--howto-sweep',String(reduced?1:ramp(p,.09,.23)));
      el.style.setProperty('--howto-night',String(night));
      const tone=night>.5?'dark':'light';if(el.dataset.tone!==tone)el.dataset.tone=tone;
      el.dataset.phase=phase;el.dataset.step=String(active);
      if(last!==phase){last=phase;window.dispatchEvent(new Event('gojet:howto-phase'));}
    };
    const queue=()=>{if(!frame)frame=requestAnimationFrame(draw);};queue();
    addEventListener('scroll',queue,{passive:true});addEventListener('resize',queue);
    const mq=matchMedia('(prefers-reduced-motion: reduce)');mq.addEventListener('change',queue);
    return()=>{cancelAnimationFrame(frame);removeEventListener('scroll',queue);removeEventListener('resize',queue);mq.removeEventListener('change',queue);};
  },[]);
  return <section ref={section} id="como-usar" className="gj-section gj-howto" data-tone="light" aria-labelledby="como-usar-title">
    <div className="gj-howto__sticky">
      <header ref={head} className="gj-section__head"><h2 id="como-usar-title" data-focus-target tabIndex={-1}><Words>{m.howto.t1}</Words> <em>{m.howto.t2.split(/(4)/).map((part,i)=>part==='4'?<span key={i} className="w"><span className="wi" data-howto-number>4</span></span>:<Words key={i} offset={2}>{part}</Words>)}</em></h2></header>
      <div ref={film} className="gj-howto__layout">
        <VideoPlayer/>
        <div className="gj-howto__story" onPointerMove={e=>{if(isReduced())return;const b=e.currentTarget.querySelector<HTMLButtonElement>('.gj-guide-link');if(!b)return;const r=b.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2,k=Math.max(0,1-Math.hypot(Math.max(0,Math.abs(dx)-r.width/2),dy)/95);b.style.setProperty('--link-x',`${Math.max(-3,Math.min(3,dx*.035*k))}px`);b.style.setProperty('--link-y',`${-3*k}px`);b.style.setProperty('--link-life',String(k));}} onPointerLeave={e=>{const b=e.currentTarget.querySelector('.gj-guide-link');b?.removeAttribute('style');}} onPointerCancel={e=>{e.currentTarget.querySelector('.gj-guide-link')?.removeAttribute('style');}} onPointerUp={e=>{if(e.pointerType!=='mouse')e.currentTarget.querySelector('.gj-guide-link')?.removeAttribute('style');}}>
        <ol ref={steps} className="gj-steps">{m.howto.steps.map((s,i)=><li key={i} className="gj-step"><h3>{s.t}</h3><p>{s.d}</p><span className="gj-step__progress" aria-hidden="true"><i/></span></li>)}</ol>
        <p className="gj-section__more"><button type="button" className="gj-link gj-guide-link" aria-label={`${moreInfo} — ${m.howto.more}`} title={m.howto.more} aria-haspopup="dialog" aria-controls="gj-rental-guide" onClick={()=>guide.current?.showModal()}>{moreInfo} ↗</button></p></div>
      </div>
    </div>
    <dialog ref={guide} id="gj-rental-guide" className="gj-guide-dialog" aria-label={m.howto.more}><header><h3>{m.howto.more}</h3><button type="button" aria-label={m.header.close} onClick={()=>guide.current?.close()}>×</button></header><ol>{m.howto.ten.map((step,i)=><li key={i}>{step}</li>)}</ol></dialog>
  </section>;
}
