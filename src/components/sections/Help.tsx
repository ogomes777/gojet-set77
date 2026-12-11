'use client';
import {useState} from 'react';
import {useM,fmt} from '@/i18n';
import {IDENTITY} from '@/content/jet';

/** FAQ editorial: hover transitório, toque/clique persistente, teclado nativo. */
export default function Help(){
 const m=useM();
 const [preview,setPreview]=useState<number|null>(null),[selected,setSelected]=useState<number|null>(null);
 const active=preview??selected;
 return <section id="ajuda" className="gj-section gj-help gj-faq-end" data-tone="light" aria-labelledby="ajuda-title"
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
