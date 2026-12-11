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
  const el=host.current,v=video.current,section=el?.closest<HTMLElement>('.jf');if(!el||!v||!section)return;
  const safari=/iPhone|iPad|iPod/.test(navigator.userAgent)||(/Safari/.test(navigator.userAgent)&&!/Chrome|Chromium|Edg|Android/.test(navigator.userAgent));
  const sources=safari?[...files.mov,...files.webm]:[...files.webm,...files.mov];
  const mq=matchMedia('(prefers-reduced-motion: reduce)');let visible=false,index=-1,disposed=false;
  const reduced=()=>mq.matches||document.documentElement.dataset.motion==='reduced';
  const active=()=>visible&&!document.hidden&&!reduced()&&Number(section.style.getPropertyValue('--front'))>.03;
  const next=()=>{if(disposed||!active())return;el.dataset.videoReady='false';if(++index>=sources.length)return;v.src=sources[index];v.load();void v.play().catch(()=>{});};
  const sync=()=>{if(disposed)return;if(active()){if(index<0)next();else if(index<sources.length&&v.paused)void v.play().catch(()=>{});}else{v.pause();if(reduced())el.dataset.videoReady='false';}};
  const ready=()=>{if(active())el.dataset.videoReady='true';};
  const fail=()=>{el.dataset.videoReady='false';next();};
  const io=new IntersectionObserver(([e])=>{visible=e.isIntersecting;sync();});io.observe(section);
  const mo=new MutationObserver(sync);mo.observe(section,{attributes:true,attributeFilter:['style']});mo.observe(document.documentElement,{attributes:true,attributeFilter:['data-motion']});
  v.addEventListener('playing',ready);v.addEventListener('error',fail);mq.addEventListener('change',sync);document.addEventListener('visibilitychange',sync);
  return()=>{disposed=true;io.disconnect();mo.disconnect();v.removeEventListener('playing',ready);v.removeEventListener('error',fail);mq.removeEventListener('change',sync);document.removeEventListener('visibilitychange',sync);v.pause();v.removeAttribute('src');v.load();};
 },[]);
 return <div ref={host} className="jf__front jf__front--official" data-video-ready="false" aria-hidden="true"><img src="/product/jet-scooter.webp" alt="" width={481} height={799} decoding="async" loading="lazy"/><video ref={video} muted playsInline loop preload="none" disablePictureInPicture tabIndex={-1}/></div>;
}
