'use client';
import {useEffect,useRef,useState} from 'react';
import {rig} from '@/experience/scooter/rig';
import {allowWebGL,isReduced,clamp,ramp,mix} from '@/experience/motion';
import type {Pose} from '@/experience/scooter/pose';

/** Six-spoke fallback based on the front wheel geometry. No second WebGL context. */
function WheelFallback(){return <svg viewBox="0 0 400 400" className="jf-macro__fallback" aria-hidden="true"><defs><radialGradient id="jfm-tire"><stop offset=".68" stopColor="#0a111d"/><stop offset=".86" stopColor="#2c3642"/><stop offset="1" stopColor="#0a0e15"/></radialGradient><linearGradient id="jfm-metal" x2="1" y2="1"><stop stopColor="#a2d7ff"/><stop offset=".38" stopColor="#397bbd"/><stop offset="1" stopColor="#173a72"/></linearGradient><radialGradient id="jfm-hub"><stop stopColor="#7f9ebd"/><stop offset="1" stopColor="#15263a"/></radialGradient></defs><circle cx="200" cy="200" r="185" fill="url(#jfm-tire)"/><circle cx="200" cy="200" r="150" fill="none" stroke="#394b5f" strokeWidth="3"/><circle cx="200" cy="200" r="139" fill="none" stroke="url(#jfm-metal)" strokeWidth="20"/>{Array.from({length:6},(_,i)=><path key={i} transform={'rotate('+i*60+' 200 200)'} d="M185 177 L193 67 L212 67 L216 177 Z" fill="url(#jfm-metal)" stroke="#699bd0" strokeWidth="1"/>)}<circle cx="200" cy="200" r="36" fill="url(#jfm-hub)" stroke="#326aab" strokeWidth="5"/><circle cx="200" cy="200" r="12" fill="#a3b7c9"/></svg>}

export default function WheelMacro(){
 const host=useRef<HTMLDivElement>(null),pose=useRef<Pose|null>(null);const [ready,setReady]=useState(false);
 useEffect(()=>{
  const node=host.current,ancestor=node?.closest<HTMLElement>('.jf');if(!node||!ancestor)return;
  const el:HTMLDivElement=node,section:HTMLElement=ancestor;
  let frame=0,disposed=false,visible=false,loaded=false,loading=false,last=0,idleAngle=0;
  let pointer:number|null=null,px=0,py=0,eventTime=0,yaw=0,pitch=0,vy=0,vp=0;
  const hit=el.querySelector<HTMLButtonElement>('.jf-macro__hit')!;
  const register=rig.register(el,()=>pose.current,7);
  const start=()=>{if(!frame&&visible&&!document.hidden)frame=requestAnimationFrame(draw);};
  const load=()=>{if(!allowWebGL()||loaded||loading)return;loading=true;void rig.load().then(ok=>{loading=false;if(disposed)return;loaded=ok;setReady(ok&&allowWebGL());start();});};
  const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
  const down=(e:PointerEvent)=>{
   if(isReduced()||pointer!==null||(e.pointerType==='mouse'&&e.button!==0)||el.dataset.interactive!=='true')return;
   pointer=e.pointerId;px=e.clientX;py=e.clientY;eventTime=performance.now();vy=vp=0;
   hit.setPointerCapture(e.pointerId);el.dataset.dragging='true';start();
  };
  const move=(e:PointerEvent)=>{
   if(pointer!==e.pointerId)return;
   const now=performance.now(),dt=Math.max(.008,Math.min(.08,(now-eventTime)/1000)),dx=e.clientX-px,dy=e.clientY-py;
   const sy=dx*.009,sp=dy*.009;yaw=wrap(yaw+sy);pitch=wrap(pitch+sp);
   vy=Math.max(-5,Math.min(5,sy/dt));vp=Math.max(-5,Math.min(5,sp/dt));px=e.clientX;py=e.clientY;eventTime=now;start();
  };
  const release=()=>{if(pointer===null)return;const id=pointer;pointer=null;if(hit.hasPointerCapture(id))hit.releasePointerCapture(id);el.dataset.dragging='false';if(performance.now()-eventTime>100){vy=vp=0;}start();};
  const key=(e:KeyboardEvent)=>{const d=.19;if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key))return;e.preventDefault();vy=vp=0;if(e.key==='Home'){yaw=pitch=0;}else if(e.key==='ArrowLeft')yaw=wrap(yaw-d);else if(e.key==='ArrowRight')yaw=wrap(yaw+d);else if(e.key==='ArrowUp')pitch=wrap(pitch-d);else pitch=wrap(pitch+d);start();};
  function draw(now:number){
   frame=0;const w=el.clientWidth,h=el.clientHeight,r=section.getBoundingClientRect(),p=clamp((innerHeight-r.top)/Math.max(1,r.height));
   const red=isReduced(),rise=ramp(p,.02,.29),exit=ramp(p,.40,.56),opacity=rise*(1-exit);
   const energy=ramp(p,.11,.30)*(1-ramp(p,.43,.56));const dt=last?Math.min(.05,(now-last)/1000):1/60;last=now;
   const interactive=!red&&opacity>.25&&p<.49;
   el.dataset.interactive=String(interactive);hit.tabIndex=interactive?0:-1;
   if(!interactive&&pointer!==null)release();
   if(!red){
    if(pointer===null){yaw=wrap(yaw+vy*dt);pitch=wrap(pitch+vp*dt);const decay=Math.exp(-7*dt);vy*=decay;vp*=decay;}
    // Motor speed is time-based, never subtracts scroll delta on reverse.
    idleAngle=wrap(idleAngle+dt*(pointer!==null?.35:1.65+energy*3.5));
   }
   const angle=red?0:idleAngle,yp=wrap(mix(-.43,-.16,rise)+exit*.35+yaw),pp=mix(12,4,rise)+exit*13+pitch*180/Math.PI;
   el.style.setProperty('--macro-angle',String(angle)+'rad');el.style.setProperty('--macro-energy',String(energy));
   el.style.setProperty('--macro-yaw',String(yp)+'rad');el.style.setProperty('--macro-pitch',String(pp)+'deg');
   el.style.setProperty('--macro-orbit-y',String(yaw));el.style.setProperty('--macro-orbit-x',String(pitch));
   if(loaded&&allowWebGL()&&!red&&opacity>.002&&w>2&&h>2){
     pose.current={part:'front-wheel',x:w*.5,y:h*.5,width:Math.min(w,h)*.78,pitch:pp,yaw:yp,wheelAngle:angle,opacity:1};rig.kick();
   }else if(pose.current){pose.current=null;rig.kick();}
   if(visible&&!document.hidden&&!red&&p<.56&&opacity>.001)start();else last=0;
  }
  const io=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;if(visible){load();start();}else{release();cancelAnimationFrame(frame);frame=0;last=0;pose.current=null;rig.kick();}},{rootMargin:'10% 0px'});io.observe(section);
  const change=()=>{if(disposed)return;setReady(loaded&&allowWebGL());if(visible){load();start();}};
  const observer=new MutationObserver(change);observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-motion','data-webgl']});
  const mq=matchMedia('(prefers-reduced-motion: reduce)');mq.addEventListener('change',change);
  hit.addEventListener('pointerdown',down);hit.addEventListener('pointermove',move);hit.addEventListener('pointerup',release);hit.addEventListener('pointercancel',release);hit.addEventListener('lostpointercapture',release);hit.addEventListener('keydown',key);
  addEventListener('scroll',start,{passive:true});addEventListener('resize',start);addEventListener('gojet:rig',change);document.addEventListener('visibilitychange',start);
  return()=>{disposed=true;visible=false;release();cancelAnimationFrame(frame);pose.current=null;register();rig.kick();io.disconnect();observer.disconnect();mq.removeEventListener('change',change);hit.removeEventListener('pointerdown',down);hit.removeEventListener('pointermove',move);hit.removeEventListener('pointerup',release);hit.removeEventListener('pointercancel',release);hit.removeEventListener('lostpointercapture',release);hit.removeEventListener('keydown',key);removeEventListener('scroll',start);removeEventListener('resize',start);removeEventListener('gojet:rig',change);document.removeEventListener('visibilitychange',start);};
 },[]);
 return <div ref={host} className="jf__macro" data-macro={ready?'3d':'2d'} data-interactive="false"><div className="jf-macro__light" aria-hidden="true"/><div className="jf-macro__fallback-wrap" aria-hidden="true"><WheelFallback/></div><button className="jf-macro__hit" type="button" tabIndex={-1} aria-label="360° — JET" title="360° — JET"/></div>;
}
