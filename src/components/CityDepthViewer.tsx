'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import dynamic from 'next/dynamic';
import {useLang} from '@/i18n';
import ThemeDots from './ThemeDots';
import type {CityMedia} from '@/content/city-guides';

const DepthGallery=dynamic(()=>import('./originkit/DepthGallery'),{ssr:false});
const LABELS:Record<string,readonly string[]>={
 pt:['Role ou arraste para explorar','Reproduzir vídeo','Voltar ao acervo','Escolher mídia'],
 en:['Scroll or drag to explore','Play video','Return to gallery','Choose media'],
 es:['Desplaza o arrastra para explorar','Reproducir vídeo','Volver a la galería','Elegir contenido'],
 it:['Scorri o trascina per esplorare','Riproduci video','Torna alla galleria','Scegli contenuto'],
 fr:['Défilez ou glissez pour explorer','Lire la vidéo','Retour à la galerie','Choisir un média'],
 de:['Scrollen oder ziehen','Video abspielen','Zur Galerie','Medium wählen'],
 ja:['スクロールまたはドラッグ','動画を再生','ギャラリーに戻る','メディアを選択'],
 zh:['滚动或拖动探索','播放视频','返回图库','选择媒体'],
 ko:['스크롤하거나 드래그하세요','동영상 재생','갤러리로 돌아가기','미디어 선택'],
 ru:['Прокрутите или перетащите','Воспроизвести видео','Вернуться в галерею','Выбрать медиа']
};
export default function CityDepthViewer({media,initial,city,closeLabel,sourceLabel,onClose}:{media:CityMedia[];initial:number;city:string;closeLabel:string;sourceLabel:string;onClose:()=>void}){
 const lang=useLang(),u=LABELS[lang]||LABELS.en;
 const ordered=useMemo(()=>[...media.slice(initial),...media.slice(0,initial)],[media,initial]);
 const cover=media.find(m=>m.kind==='image')?.src;
 const fallback='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500"><rect width="800" height="500" fill="#102b47"/><path d="M350 170L480 250 350 330Z" fill="#8fc8ff"/></svg>');
 const plates=useMemo(()=>ordered.map(m=>m.kind==='image'?m.src:cover||fallback),[ordered,cover,fallback]);
 const stage=useRef<HTMLDivElement>(null),film=useRef<HTMLVideoElement>(null);
 const [index,setIndex]=useState(0),[playing,setPlaying]=useState(ordered[0]?.kind==='video'),[reduced,setReduced]=useState(false),[hidden,setHidden]=useState(false),[dark,setDark]=useState(true),[size,setSize]=useState({w:520,h:390});
 const current=ordered[index]||ordered[0];
 const previous=useRef(0);
 const [offset,setOffset]=useState(0);
 useEffect(()=>{
  const mq=matchMedia('(prefers-reduced-motion: reduce)');
  const sync=()=>{setReduced(mq.matches||document.documentElement.dataset.motion==='reduced');setDark(document.documentElement.dataset.theme!=='light');};
  const visibility=()=>setHidden(document.hidden);
  sync();visibility();mq.addEventListener('change',sync);document.addEventListener('visibilitychange',visibility);
  const mo=new MutationObserver(sync);mo.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme','data-motion']});
  return()=>{mq.removeEventListener('change',sync);document.removeEventListener('visibilitychange',visibility);mo.disconnect();};
 },[]);
 useEffect(()=>{const el=stage.current;if(!el)return;const resize=()=>{const w=Math.round(Math.min(930,el.clientWidth*.75,el.clientHeight*1.4)),h=Math.round(Math.min(el.clientHeight*.86,w*.78));if(w>0&&h>0)setSize({w,h});};const ro=new ResizeObserver(resize);ro.observe(el);resize();return()=>ro.disconnect();},[]);
 // Originkit has no index callback. Read only the inline opacity it already
 // writes, at a low frequency, to keep credits and the video action in sync.
 useEffect(()=>{
  if(reduced||playing||hidden)return;
  const el=stage.current;if(!el)return;
  const sync=()=>{const imgs=Array.from(el.querySelectorAll<HTMLImageElement>('img'));let best=-1,alpha=0;imgs.forEach((img,i)=>{const face=img.parentElement;const v=Number(face?.style.opacity||0);if(face?.style.visibility==='visible'&&v>alpha){best=i;alpha=v;}});if(best>=0){const n=(best+offset)%ordered.length;if(n!==previous.current){previous.current=n;setIndex(n);}}};
  const timer=window.setInterval(sync,120);sync();return()=>window.clearInterval(timer);
 },[ordered.length,reduced,playing,hidden,offset]);
 // Re-mount on return with the last active plate at the front, not at a
 // different city. The original source itself stays byte-for-byte unchanged.
 const rotated=useMemo(()=>[...plates.slice(offset),...plates.slice(0,offset)],[plates,offset]);
 useEffect(()=>{if(!playing&&!hidden&&!reduced){previous.current=offset;setIndex(offset);}},[offset,playing,hidden,reduced]);
 useEffect(()=>{const el=film.current;if(!el||!playing)return;if(hidden||reduced)el.pause();else{el.muted=true;void el.play().catch(()=>{});}return()=>el.pause();},[playing,hidden,reduced,index]);
 const closeFilm=()=>{setOffset(index);setPlaying(false);};
 const key=(e:React.KeyboardEvent<HTMLDivElement>)=>{if(playing||!['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','PageDown','PageUp'].includes(e.key)||e.target instanceof HTMLSelectElement)return;e.preventDefault();const sign=['ArrowUp','ArrowLeft','PageUp'].includes(e.key)?-1:1;
  if(reduced){const n=(index+sign+ordered.length)%ordered.length;setIndex(n);previous.current=n;return;}
  stage.current?.querySelector('div')?.dispatchEvent(new WheelEvent('wheel',{deltaY:sign*460,bubbles:true,cancelable:true}));
 };
 if(!current)return null;
 return <div className="gj-city-depth-viewer" onKeyDown={key}>
  <div className="gj-city-depth-themes"><ThemeDots/></div>
  <button className="gj-city-depth-close" type="button" aria-label={closeLabel} title={closeLabel} onClick={onClose} autoFocus><svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg></button>
  <div ref={stage} className="gj-city-depth-stage" tabIndex={0} aria-label={city+' · '+u[0]}>
   {playing&&current.kind==='video'?<div className="gj-city-depth-film"><video ref={film} key={current.src} src={current.src} controls muted loop playsInline autoPlay={!hidden&&!reduced} preload="metadata" aria-label={current.alt}/><button type="button" onClick={closeFilm}>{u[2]} ↗</button></div>:reduced||hidden?<img className="gj-city-depth-still" src={plates[index]} alt={current.alt}/>:<DepthGallery images={rotated} background={dark?'#0b1522':'#f3f5f8'} cardWidth={size.w} cardHeight={size.h} depth={5} spread={2.4} radius={3} mood={{strength:3,blobSize:5,grain:0}} parallax={{pointer:6,breath:5,drift:4}} sensitivity={5} smoothing={7} style={{touchAction:'none'}}/>}
  </div>
  <div className="gj-city-depth-caption">
   <p lang="pt-BR">{current.alt||city}</p><a href={current.source} target="_blank" rel="noopener noreferrer">{sourceLabel}: {current.credit} ↗</a>
   <div className="gj-city-depth-meta"><span>{index+1} / {ordered.length}</span>{!playing&&ordered.length>1&&<span>{u[0]}</span>}
    {!playing&&current.kind==='video'&&<button type="button" onClick={()=>setPlaying(true)}>{u[1]} ▶</button>}
    {reduced&&ordered.length>1&&!playing&&<select aria-label={u[3]} value={index} onChange={e=>setIndex(Number(e.target.value))}>{ordered.map((m,i)=><option key={m.src} value={i}>{i+1} · {m.alt||city}</option>)}</select>}
   </div>
  </div>
 </div>;
}
