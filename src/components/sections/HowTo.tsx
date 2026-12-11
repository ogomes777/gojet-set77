'use client';
import { useEffect, useRef } from 'react';
import { useM } from '@/i18n';
import { clamp, isReduced } from '@/experience/motion';
import Words from '../Words';
import VideoPlayer from './VideoPlayer';

export default function HowTo() {
  const m=useM();
  const section=useRef<HTMLElement>(null), steps=useRef<HTMLOListElement>(null), guide=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    let frame=0;
    const draw=()=>{frame=0;const el=section.current, list=steps.current;if(!el||!list)return;
      const r=el.getBoundingClientRect(), stage=el.querySelector<HTMLElement>('.gj-howto__sticky');
      const span=Math.max(1,r.height-(stage?.offsetHeight||innerHeight));
      const p=isReduced()?1:clamp(-r.top/span);
      Array.from(list.children).forEach((node,i)=>{const li=node as HTMLElement;const bounds=li.getBoundingClientRect();const f=isReduced()?1:innerWidth<=700?clamp((innerHeight*.83-bounds.top)/(Math.max(1,bounds.height)+innerHeight*.18)):clamp(p*4-i);
        li.style.setProperty('--step-progress',String(f));li.style.setProperty('--step-alpha',String(isReduced()?1:.42+.58*clamp(f*3+.18)));});
      el.style.setProperty('--howto-sweep',String(p));
    };
    const queue=()=>{if(!frame)frame=requestAnimationFrame(draw);};queue();
    addEventListener('scroll',queue,{passive:true});addEventListener('resize',queue);
    return()=>{cancelAnimationFrame(frame);removeEventListener('scroll',queue);removeEventListener('resize',queue);};
  },[]);
  return <section ref={section} id="como-usar" className="gj-section gj-howto" data-tone="light" aria-labelledby="como-usar-title">
    <div className="gj-howto__sticky">
      <header className="gj-section__head"><h2 id="como-usar-title" data-focus-target tabIndex={-1}><Words>{m.howto.t1}</Words> <em><Words offset={2}>{m.howto.t2}</Words></em></h2></header>
      <div className="gj-howto__layout">
        <ol ref={steps} className="gj-steps">{m.howto.steps.map((s,i)=><li key={i} className="gj-step"><h3>{s.t}</h3><p>{s.d}</p><span className="gj-step__progress" aria-hidden="true"><i/></span></li>)}</ol>
        <VideoPlayer/>
      </div>
      <p className="gj-section__more"><button type="button" className="gj-guide-link" onClick={()=>guide.current?.showModal()}>{m.howto.more}</button></p>
    </div>
    <dialog ref={guide} className="gj-guide-dialog" aria-label={m.howto.more}><header><h3>{m.howto.more}</h3><button type="button" aria-label={m.header.close} onClick={()=>guide.current?.close()}>×</button></header><ol>{m.howto.ten.map((step,i)=><li key={i}>{step}</li>)}</ol></dialog>
  </section>;
}
