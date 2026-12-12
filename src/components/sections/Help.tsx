'use client';
import {useEffect,useRef,useState} from 'react';
import {useM,fmt} from '@/i18n';
import {IDENTITY} from '@/content/jet';
import {isReduced,ramp} from '@/experience/motion';

/** FAQ editorial: hover transitório, toque/clique persistente, teclado nativo. */
export default function Help(){
 const m=useM();const section=useRef<HTMLElement>(null);
 useEffect(()=>{const el=section.current;if(!el)return;let frame=0;const draw=()=>{frame=0;const h=innerHeight;el.querySelectorAll<HTMLElement>('.gj-faq-item,.gj-help__company').forEach(n=>{const r=n.getBoundingClientRect();const f=isReduced()?1:ramp((h-r.top)/h,.04,.27)*ramp(r.bottom/h,.01,.12);n.style.setProperty('--faq-reveal',String(f));});};const queue=()=>{if(!frame)frame=requestAnimationFrame(draw);};queue();addEventListener('scroll',queue,{passive:true});addEventListener('resize',queue);const ro=new ResizeObserver(queue);ro.observe(el);const mo=new MutationObserver(queue);mo.observe(document.documentElement,{attributes:true,attributeFilter:['data-motion']});return()=>{cancelAnimationFrame(frame);removeEventListener('scroll',queue);removeEventListener('resize',queue);ro.disconnect();mo.disconnect();};},[]);
 const [preview,setPreview]=useState<number|null>(null),[selected,setSelected]=useState<number|null>(null);
 const active=preview??selected;
 return <section ref={section} id="ajuda" className="gj-section gj-help gj-faq-end" data-tone="light" aria-labelledby="ajuda-title"
 onKeyDown={e=>{if(e.key==='Escape'){setPreview(null);setSelected(null);}}}>
   <h2 className="sr-only" id="ajuda-title" data-focus-target tabIndex={-1}>FAQ</h2>
   <div className="gj-faq" onPointerLeave={()=>setPreview(null)} onTouchMove={e=>{
     const touch=e.touches[0];if(!touch)return;
     const hit=document.elementFromPoint(touch.clientX,touch.clientY)?.closest<HTMLElement>('[data-faq-index]');
     setPreview(hit&&e.currentTarget.contains(hit)?Number(hit.dataset.faqIndex):null);
   }} onTouchEnd={()=>setPreview(null)} onTouchCancel={()=>setPreview(null)}>
    {m.help.faq.map((f,i)=>{
      const open=active===i;
      return <article key={i} className="gj-faq-item" data-faq-index={i} data-open={open}
        onPointerLeave={e=>{if(e.pointerType==='mouse')setPreview(v=>v===i?null:v);}}>
       <button type="button" className="gj-faq-question" id={'faq-question-'+i} aria-expanded={open} aria-controls={'faq-answer-'+i}
        onPointerEnter={e=>{if(e.pointerType==='mouse')setPreview(i);}}
        onClick={()=>{setPreview(null);setSelected(v=>v===i?null:i);}}>
        <span>{f.q}</span><span className="gj-faq-plus" aria-hidden="true">+</span>
       </button>
       <div className="gj-faq-answer" id={'faq-answer-'+i} role="region" aria-labelledby={'faq-question-'+i} aria-hidden={!open} inert={!open}><div><p>{f.a}</p></div></div>
      </article>;
    })}
   </div>
   <p className="gj-fine gj-help__company">{fmt(m.help.company,{cnpj:IDENTITY.cnpj})}</p>
 </section>;
}
