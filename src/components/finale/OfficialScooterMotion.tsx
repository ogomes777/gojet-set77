'use client';
import {useEffect,useRef} from 'react';
const files={
 webm:['/product/jet-official-motion-cbb04848.webm','https://jetshr.com.br/video/scooter-turn-960.webm?v=cbb04848'],
 mov:['/product/jet-official-motion-82ffb2af.mov','https://jetshr.com.br/video/scooter-turn-960.mov?v=82ffb2af']
};
/** Original 4.5-second partial product movement, never a synthesized 360. */
export default function OfficialScooterMotion(){
 const host=useRef<HTMLDivElement>(null),video=useRef<HTMLVideoElement>(null);
 useEffect(()=>{
  const el=host.current,v=video.current,section=el?.closest<HTMLElement>('.gj-finale-tail');if(!el||!v||!section)return;
  const gallery=section.querySelector<HTMLElement>('#previews'),faq=section.querySelector<HTMLElement>('#ajuda'),footer=section.querySelector<HTMLElement>('#rodape');if(!gallery||!faq||!footer)return;
  const clamp=(x:number)=>Math.max(0,Math.min(1,x));
  const smooth=(x:number)=>{const t=clamp(x);return t*t*(3-2*t);};
  const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
  let frame=0,opacity=0,nearFooter=false;
  const safari=/iPhone|iPad|iPod/.test(navigator.userAgent)||(/Safari/.test(navigator.userAgent)&&!/Chrome|Chromium|Edg|Android/.test(navigator.userAgent));
  const sources=safari?[...files.mov,...files.webm]:[...files.webm,...files.mov];
  const mq=matchMedia('(prefers-reduced-motion: reduce)');let visible=false,index=-1,disposed=false;
  const reduced=()=>mq.matches||document.documentElement.dataset.motion==='reduced';
  const active=()=>visible&&!document.hidden&&!reduced()&&nearFooter&&opacity>.03;
  const next=()=>{if(disposed||!active())return;el.dataset.videoReady='false';if(++index>=sources.length)return;v.src=sources[index];v.load();void v.play().catch(()=>{});};
  const sync=()=>{if(disposed)return;if(active()){if(index<0)next();else if(index<sources.length&&v.paused)void v.play().catch(()=>{});else if(v.readyState>=2)el.dataset.videoReady='true';}else{v.pause();el.dataset.videoReady='false';}};
  const ready=()=>{if(active())el.dataset.videoReady='true';};
  const fail=()=>{el.dataset.videoReady='false';next();};
  const draw=()=>{frame=0;
    const h=innerHeight,w=section.clientWidth,base=section.getBoundingClientRect(),g=gallery.getBoundingClientRect(),q=faq.getBoundingClientRect(),f=footer.getBoundingClientRect();
    const gp=clamp(-g.top/Math.max(1,g.height-h));
    const entry=smooth((gp-.58)/.30), crossing=smooth((h-q.top)/(h*.90)), final=smooth((h-f.top)/(h*.90));
    const mobile=w<=860;
    // One continuous path, in document coordinates. No clipping at the FAQ/footer boundary.
    const width=mix(mix(Math.min(w*.40,h*.68),Math.min(w*(mobile ? .32:.24),h*.38),crossing),Math.min(w*(mobile ? .66:.50),h*(mobile ? .48:.80)),final);
    const x=mix(mix(w*.78,w*(mobile ? .84:.87),crossing),w*(mobile ? .72:.73),final);
    const centerY=mix(mix(h*.35,h*.52,entry),h*(mobile ? .30:.48),final);
    const localY=Math.max(0,Math.min(section.offsetHeight-h,-base.top))+centerY-width/2;
    opacity=reduced()?0:entry*(mobile?mix(1,.18,crossing*(1-final)):mix(1,.65,crossing*(1-final)));
    nearFooter=final>.85;
    el.style.width=width+'px';el.style.transform='translate3d('+(x-width/2)+'px,'+localY+'px,0)';el.style.opacity=String(opacity);
    sync();
  };
  const queue=()=>{if(!frame)frame=requestAnimationFrame(draw);};
  const io=new IntersectionObserver(([e])=>{visible=e.isIntersecting;if(visible)queue();else sync();});io.observe(section);
  window.addEventListener('scroll',queue,{passive:true});window.addEventListener('resize',queue);draw();
  const mo=new MutationObserver(queue);mo.observe(document.documentElement,{attributes:true,attributeFilter:['data-motion','data-theme']});const ro=new ResizeObserver(queue);ro.observe(section);ro.observe(faq);
  v.addEventListener('playing',ready);v.addEventListener('error',fail);mq.addEventListener('change',queue);document.addEventListener('visibilitychange',sync);
  return()=>{disposed=true;cancelAnimationFrame(frame);window.removeEventListener('scroll',queue);window.removeEventListener('resize',queue);ro.disconnect();io.disconnect();mo.disconnect();v.removeEventListener('playing',ready);v.removeEventListener('error',fail);mq.removeEventListener('change',queue);document.removeEventListener('visibilitychange',sync);v.pause();v.removeAttribute('src');v.load();};
 },[]);
 return <div ref={host} className="jf__front--official gj-tail-scooter" data-video-ready="false" aria-hidden="true"><img src="/product/jet-scooter.webp" alt="" width={481} height={799} decoding="async" loading="lazy"/><video ref={video} muted playsInline loop preload="none" disablePictureInPicture tabIndex={-1}/></div>;
}
