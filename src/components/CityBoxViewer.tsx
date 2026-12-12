'use client';
import {useCallback,useEffect,useMemo,useRef,useState,type PointerEvent as ReactPointerEvent} from 'react';
import dynamic from 'next/dynamic';
import type {CityMedia} from '@/content/city-guides';
import {useLang} from '@/i18n';
const BoxCarousel=dynamic(()=>import('./originkit/BoxCarousel'),{ssr:false});
const labels={
 pt:['Pausar rotação','Continuar rotação','Arraste para girar','Fechar mídia'],
 en:['Pause rotation','Resume rotation','Drag to rotate','Close media'],
 es:['Pausar rotación','Reanudar rotación','Arrastra para girar','Cerrar contenido'],
 it:['Pausa rotazione','Riprendi rotazione','Trascina per ruotare','Chiudi contenuto'],
 fr:['Suspendre la rotation','Reprendre la rotation','Glisser pour tourner','Fermer le média'],
 de:['Drehung anhalten','Drehung fortsetzen','Zum Drehen ziehen','Medien schließen'],
 ja:['回転を一時停止','回転を再開','ドラッグして回転','閉じる'],
 zh:['暂停旋转','继续旋转','拖动旋转','关闭媒体'],
 ko:['회전 일시 정지','회전 재개','끌어서 회전','미디어 닫기']
} as const;
const moveEase={duration:1.25,delay:0,ease:[.44,0,.56,1] as [number,number,number,number]};
export default function CityBoxViewer({media,initial,city,closeLabel,sourceLabel,onClose}:{media:CityMedia[];initial:number;city:string;closeLabel:string;sourceLabel:string;onClose:()=>void}){
 const lang=useLang(),u=labels[lang]||labels.en;
 const original=useMemo(()=>[...media.slice(initial),...media.slice(0,initial)],[media,initial]);
 // Supply complete cycles when fewer than four assets are available; the
 // original component's fallback placeholders are never used for a real city.
 const items=useMemo(()=>{const list=original.map(m=>({type:m.kind,srcUrl:m.src,alt:m.alt,poster:m.kind==='video'?media.find(x=>x.kind==='image')?.src:undefined}));return list.length<4?Array.from({length:Math.ceil(4/list.length)},()=>list).flat():list;},[original,media]);
 const [index,setIndex]=useState(0),[mode,setMode]=useState<'drag'|'autoplay'>('drag'),[paused,setPaused]=useState(false),[reduced,setReduced]=useState(false),[size,setSize]=useState({w:360,h:240});
 const stage=useRef<HTMLDivElement>(null),cube=useRef<HTMLDivElement>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null),gesture=useRef(false),lastInput=useRef(0);
 const current=original[index%original.length];
 const clear=useCallback(()=>{if(timer.current!==null){clearTimeout(timer.current);timer.current=null;}},[]);
 useEffect(()=>{const mq=matchMedia('(prefers-reduced-motion: reduce)');const update=()=>setReduced(mq.matches||document.documentElement.dataset.motion==='reduced');update();mq.addEventListener('change',update);const mo=new MutationObserver(update);mo.observe(document.documentElement,{attributes:true,attributeFilter:['data-motion']});return()=>{mq.removeEventListener('change',update);mo.disconnect();};},[]);
 useEffect(()=>{const el=stage.current;if(!el)return;const resize=()=>{const w=Math.max(100,Math.min(510,el.clientWidth*.64,el.clientHeight*.92));setSize({w:Math.round(w),h:Math.round(w*.66)});};const ro=new ResizeObserver(resize);ro.observe(el);resize();return()=>ro.disconnect();},[]);
 const schedule=useCallback(()=>{
  clear();if(paused||reduced||gesture.current||original.length<2||document.hidden)return;
  const wait=Math.max(current?.kind==='video'?12000:4600,1400-(performance.now()-lastInput.current));
  timer.current=setTimeout(()=>{timer.current=null;if(!gesture.current&&!document.hidden)setMode('autoplay');},wait);
 },[clear,paused,reduced,original.length,current?.kind]);
 useEffect(()=>{if(mode==='drag')schedule();return clear;},[mode,index,schedule,clear]);
 useEffect(()=>{const vis=()=>{if(document.hidden){clear();setMode('drag');}else schedule();};document.addEventListener('visibilitychange',vis);return()=>document.removeEventListener('visibilitychange',vis);},[clear,schedule]);
 const change=useCallback((n:number)=>{setIndex(n);setMode('drag');},[]);
 const start=()=>{gesture.current=true;lastInput.current=performance.now();clear();setMode('drag');};
 const end=()=>{gesture.current=false;lastInput.current=performance.now();schedule();};
 const tilt=(e:ReactPointerEvent<HTMLDivElement>)=>{if(reduced||!cube.current)return;const r=e.currentTarget.getBoundingClientRect();const x=Math.max(-1,Math.min(1,(e.clientX-r.left)/r.width*2-1)),y=Math.max(-1,Math.min(1,(e.clientY-r.top)/r.height*2-1));cube.current.style.setProperty('--box-x',String(x));cube.current.style.setProperty('--box-y',String(y));};
 const reset=()=>{cube.current?.style.setProperty('--box-x','0');cube.current?.style.setProperty('--box-y','0');};
 // Only the face pointing toward the viewer plays. The original component
 // remains unchanged; this adapter suspends background video decoders.
 useEffect(()=>{const el=cube.current;if(!el)return;let raf=0;const sync=()=>{raf=0;const box=el.querySelector<HTMLElement>('.framer-box-carousel > div');if(!box)return;let rotation=0;try{rotation=new DOMMatrixReadOnly(getComputedStyle(box).transform).m33;}catch{};for(const v of el.querySelectorAll('video')){const face=v.parentElement;if(!face)continue;let front=false;try{const a=new DOMMatrixReadOnly(getComputedStyle(box).transform);const b=new DOMMatrixReadOnly(getComputedStyle(face).transform);front=a.multiply(b).m33>.82;}catch{front=rotation>.82;}if(front&&!document.hidden&&!gesture.current){if(v.paused)void v.play().catch(()=>{});}else if(!v.paused)v.pause();}};const queue=()=>{if(!raf)raf=requestAnimationFrame(sync);};const mo=new MutationObserver(queue);mo.observe(el,{subtree:true,childList:true,attributes:true,attributeFilter:['style','src']});document.addEventListener('visibilitychange',queue);queue();return()=>{mo.disconnect();cancelAnimationFrame(raf);document.removeEventListener('visibilitychange',queue);el.querySelectorAll('video').forEach(v=>v.pause());};},[index,mode]);
 if(!current)return null;
 return <div className="gj-city-box-viewer" data-paused={paused||reduced?'true':'false'}>
  <button type="button" className="gj-city-lightbox__close gj-city-box-close" onClick={onClose} aria-label={u[3]||closeLabel} autoFocus><svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg></button>
  <div ref={stage} className="gj-city-box-stage" onPointerMove={tilt} onPointerLeave={()=>{reset();if(gesture.current)end();}} onPointerDownCapture={start} onPointerUpCapture={end} onPointerCancelCapture={()=>{reset();end();}} onLostPointerCapture={end}>
   <div ref={cube} className="gj-city-box-float"><BoxCarousel items={items} direction="left" imageWidth={size.w} imageHeight={size.h} animation={mode} ease={moveEase} dragSensitivity={4} onIndexChange={change}/></div>
  </div>
  <div className="gj-city-box-caption"><p lang="pt-BR">{current.alt||city}</p><a href={current.source} target="_blank" rel="noopener noreferrer">{sourceLabel}: {current.credit} ↗</a><div className="gj-city-box-meta"><span>{index%original.length+1} / {original.length}</span>{original.length>1&&<><span aria-hidden="true">·</span><span>{u[2]}</span>{!reduced&&<button type="button" onClick={()=>{clear();setMode('drag');setPaused(v=>!v);}} aria-label={paused?u[1]:u[0]} title={paused?u[1]:u[0]}>{paused?<svg width="12" height="12" viewBox="0 0 12 12"><path d="M3 1 11 6 3 11Z" fill="currentColor"/></svg>:<svg width="12" height="12" viewBox="0 0 12 12"><path d="M4 2v8m4-8v8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg>}</button>}</>}</div></div>
 </div>;
}
