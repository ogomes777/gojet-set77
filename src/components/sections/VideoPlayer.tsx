'use client';
import { useEffect, useRef, useState } from 'react';
import { useM } from '@/i18n';
import { isReduced } from '@/experience/motion';
import { track } from '@/lib/analytics';

export default function VideoPlayer() {
  const m=useM(), box=useRef<HTMLDivElement>(null), v=useRef<HTMLVideoElement>(null), guide=useRef<HTMLDialogElement>(null);
  const [near,setNear]=useState(false),[playing,setPlaying]=useState(false),[muted,setMuted]=useState(true);
  const manualPause=useRef(false);
  useEffect(()=>{
    const el=box.current;if(!el)return;
    const preload=new IntersectionObserver(([e])=>{if(e.isIntersecting)setNear(true);},{rootMargin:'300px'});
    const io=new IntersectionObserver(([e])=>{const video=v.current;if(!video)return;if(e.isIntersecting&&!manualPause.current&&!isReduced()&&!document.hidden){setNear(true);void video.play().catch(()=>{});}else video.pause();},{threshold:.3});
    preload.observe(el);io.observe(el);
    const vis=()=>{if(document.hidden)v.current?.pause();};document.addEventListener('visibilitychange',vis);
    return()=>{preload.disconnect();io.disconnect();document.removeEventListener('visibilitychange',vis);};
  },[]);
  const play=()=>{const el=v.current;if(!el)return;if(el.paused){manualPause.current=false;setNear(true);void el.play().then(()=>track('video_play',{id:'como-usar'})).catch(()=>{});}else{manualPause.current=true;el.pause();}};
  return <div className="gj-video" ref={box}>
    <div className="gj-video__frame" data-started={playing}>
      <video ref={v} poster="/media/jet-como-usar-poster.webp" src={near?'/media/jet-como-usar-1080.mp4':undefined} preload="metadata" muted={muted} loop playsInline aria-label={m.howto.video.label}
        onLoadedData={()=>{if(!manualPause.current&&!isReduced()&&!document.hidden&&box.current&&box.current.getBoundingClientRect().top<innerHeight&&box.current.getBoundingClientRect().bottom>0)void v.current?.play().catch(()=>{});}}
        onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)}/>
    </div>
    <div className="gj-video__controls">
      <button type="button" aria-label={playing?m.howto.video.pause:m.howto.video.resume} title={playing?m.howto.video.pause:m.howto.video.resume} onClick={play}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{playing?<path d="M9 5v14M15 5v14"/>:<path d="m8 5 12 7-12 7z"/>}</svg></button>
      <button type="button" aria-label={muted?m.howto.video.unmute:m.howto.video.mute} title={muted?m.howto.video.unmute:m.howto.video.mute} onClick={()=>{if(v.current){v.current.muted=!v.current.muted;setMuted(v.current.muted);}}}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/>{muted?<path d="m17 9 5 6m0-6-5 6"/>:<path d="M17 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>}</svg></button>
      <button type="button" aria-label={m.howto.video.transcript} title={m.howto.video.transcript} onClick={()=>guide.current?.showModal()}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg></button>
      <button type="button" aria-label={m.howto.video.full} title={m.howto.video.full} onClick={()=>void v.current?.requestFullscreen?.().catch(()=>{})}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/></svg></button>
    </div>
    <dialog ref={guide} className="gj-guide-dialog" aria-label={m.howto.video.transcript}><header><h3>{m.howto.video.transcript}</h3><button type="button" aria-label={m.header.close} onClick={()=>guide.current?.close()}>×</button></header><p>{m.howto.video.transcriptNote}</p><ol>{m.howto.ten.map((s,i)=><li key={i}>{s}</li>)}</ol></dialog>
  </div>;
}
