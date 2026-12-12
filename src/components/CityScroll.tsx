'use client';
import {useEffect,type RefObject} from 'react';
import {clamp,isReduced,ramp} from '@/experience/motion';
/** Entry is tied to the dialog viewport, never to the document behind the city. */
export const cityReveal=(top:number,height:number)=>ramp((height-top)/Math.max(height,1),.04,.35);
export const cityTailReveal=(scroll:number,max:number,height:number)=>max<=0?1:ramp(scroll,Math.max(0,max-height*.4),max);
export const cityHeroProgress=(scroll:number,height:number)=>clamp(scroll/Math.max(height*.9,1));
export function CityCountText({text}:{text:string}){
 return <span aria-label={text}>{text.split(/(\d+(?:[.,]\d+)?)/g).map((v,i)=>/^\d/.test(v)?<span key={i} data-city-count={v} aria-hidden="true">{v}</span>:<span key={i} aria-hidden="true">{v}</span>)}</span>;
}
export function useCityScroll(ref:RefObject<HTMLDialogElement|null>,key:string){
 useEffect(()=>{
  const root=ref.current;if(!root||!root.open)return;
  const targets=Array.from(root.querySelectorAll<HTMLElement>('[data-story-body] :is(h2,h3,p,li,figure,a,.gj-city-eyebrow,.gj-city-places>div,.gj-city-nearby button,.gj-guide-topics a)')).filter(e=>!e.closest('.gj-city-lightbox')&&(!e.closest('[data-city-media]')||e.matches('[data-city-media]')));
  const counts=Array.from(root.querySelectorAll<HTMLElement>('[data-city-count]'));
  targets.forEach(e=>e.setAttribute('data-city-reveal',''));
  let frame=0;
  const draw=()=>{
   frame=0;const box=root.getBoundingClientRect(),h=root.clientHeight,reduced=isReduced();
   const p=reduced?0:cityHeroProgress(root.scrollTop,h);const tail=cityTailReveal(root.scrollTop,root.scrollHeight-h,h);
   root.style.setProperty('--city-travel',String(p));root.style.setProperty('--city-hero-alpha',String(reduced?1:1-ramp(p,.25,.85)));
   targets.forEach(e=>{
    const rect=e.getBoundingClientRect(),top=rect.top-box.top;
    // Use each figure's own untransformed layout box. The entry lasts longer
    // than standard copy, and scroll/touch can reverse it without a timer.
    const media=e.hasAttribute('data-city-media');
    const v=reduced?1:media?ramp((h-top)/Math.max(1,h),.035,.48):Math.max(cityReveal(top,h),tail);
    e.style.setProperty('--city-reveal',String(v));
   });
   counts.forEach(e=>{const v=e.dataset.cityCount!;const n=Number(v.replace(',','.'));const y=e.closest('[data-city-reveal]')?.getBoundingClientRect().top??e.getBoundingClientRect().top;const f=reduced?1:Math.max(cityReveal(y-box.top,h),tail);const digits=v.split(/[.,]/)[1]?.length??0;e.textContent=(n*f).toFixed(digits).replace('.',v.includes(',')?',':'.');});
  };
  const queue=()=>{if(!frame)frame=requestAnimationFrame(draw);};queue();root.dataset.storyReady='true';
  root.addEventListener('scroll',queue,{passive:true});window.addEventListener('resize',queue);
  const resize=new ResizeObserver(queue);resize.observe(root);targets.forEach(e=>{if(e.tagName==='FIGURE')resize.observe(e);});
  const mq=matchMedia('(prefers-reduced-motion: reduce)');mq.addEventListener('change',queue);
  const pref=new MutationObserver(queue);pref.observe(document.documentElement,{attributes:true,attributeFilter:['data-motion']});

  return()=>{cancelAnimationFrame(frame);root.removeEventListener('scroll',queue);window.removeEventListener('resize',queue);mq.removeEventListener('change',queue);resize.disconnect();pref.disconnect();delete root.dataset.storyReady;targets.forEach(e=>{e.removeAttribute('data-city-reveal');e.style.removeProperty('--city-reveal');});counts.forEach(e=>{e.textContent=e.dataset.cityCount!;});};
 },[ref,key]);
}
