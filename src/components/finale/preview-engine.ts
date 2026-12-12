/** Infinite Solar Field: original perspective projection, periodic spatial lattice and inertial camera.
 * Derived from the approved standalone SET77 study. No React or external component.
 */
export type PreviewMedia={title:string;poster:string;src:string;kind:'video'|'image';credit:string;source?:string;alt:string};
type Vec={x:number;y:number;z:number};
type Item=PreviewMedia & {image:HTMLCanvasElement;status:0|1|2|3};
type Card={id:number;x:number;y:number;z:number;size:number;item:Item};
type Projection={card:Card;x:number;y:number;w:number;h:number;z:number;opacity:number};
const PERIOD={x:3900,y:2550,z:5700},NEAR=90,FAR=5400;
const axes=['x','y','z'] as const;
const zero=():Vec=>({x:0,y:0,z:0});
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const wrap=(x:number,p:number)=>((x+p/2)%p+p)%p-p/2;
const rand=(n:number)=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
const rounded=(g:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number)=>{g.beginPath();g.roundRect(x,y,w,h,Math.min(r,w/2,h/2));};
function thumbnail(source?:HTMLImageElement,video=false,size=320){
 const c=document.createElement('canvas');c.width=size;c.height=Math.round(size*9/16);const g=c.getContext('2d')!;g.scale(size/640,size/640);
 g.fillStyle='#102b48';g.fillRect(0,0,640,360);
 if(source?.naturalWidth){const s=Math.max(640/source.naturalWidth,360/source.naturalHeight),w=source.naturalWidth*s,h=source.naturalHeight*s;g.drawImage(source,(640-w)/2,(360-h)/2,w,h);}
 const shade=g.createLinearGradient(0,0,0,360);shade.addColorStop(0,'#00000000');shade.addColorStop(1,'#00000030');g.fillStyle=shade;g.fillRect(0,0,640,360);
 if(video){g.fillStyle='#124e91cc';rounded(g,284,157,72,46,11);g.fill();g.fillStyle='#fff';g.beginPath();g.moveTo(312,168);g.lineTo(312,192);g.lineTo(333,180);g.closePath();g.fill();}
 return c;
}
export function mountInfinitePortfolio(dialog:HTMLElement, reduced:boolean, catalog:PreviewMedia[], select:(item:PreviewMedia)=>void){
 const canvas=dialog.querySelector<HTMLCanvasElement>('[data-ip-canvas]')!,ctx=canvas.getContext('2d');
 if(!ctx)throw new Error('Canvas unavailable');
 const g=ctx,label=dialog.querySelector<HTMLElement>('[data-ip-title]')!;
 const low=matchMedia('(pointer:coarse)').matches || (navigator.hardwareConcurrency||8)<=4;
 const thumbSize=low?256:384,limit=low?2:4,drawLimit=low?36:75;
 const placeholders=[thumbnail(undefined,false,thumbSize),thumbnail(undefined,true,thumbSize)];
 const images:Item[]=catalog.map(m=>({...m,image:placeholders[m.kind==='video'?1:0],status:0}));
 let pending=0,disposed=false,active=false;
 const requests=new Set<HTMLImageElement>();
 const loadImage=(item:Item)=>{if(item.status!==0||pending>=limit||disposed)return;item.status=1;pending++;
  const photo=new Image();requests.add(photo);photo.decoding='async';
  const done=(ok:boolean)=>{requests.delete(photo);pending--;if(disposed)return;item.status=ok?2:3;if(ok)item.image=thumbnail(photo,item.kind==='video',thumbSize);wake();};
  photo.onload=()=>done(true);photo.onerror=()=>done(false);photo.src=item.poster;
 };
 const listeners=new AbortController();
 const cards:Card[]=Array.from({length:Math.min(150,Math.max(90,images.length*3))},(_,i)=>({id:i,x:(i%6-2.5)*650+(rand(i+11)-.5)*340,y:(Math.floor(i/6)%5-2)*510+(rand(i+91)-.5)*240,z:Math.floor(i/30)*1140+rand(i+174)*1050,size:290+rand(i+221)*200,item:images[i%images.length]}));
 let W=1,H=1,cam=zero(),velocity=zero(),goal:Vec|null=null,focused:Card|null=null,hover:Card|null=null,drawn:Projection[]=[],drift=!reduced,raf=0,last=0,running=false;
 let flight:{from:Vec;to:Vec;start:number;duration:number;opening:boolean}|null=null,origin:Vec|null=null,viewing=false;
 let dragged=false,start:{x:number;y:number}|null=null,prev:{x:number;y:number}|null=null,pointers=new Map<number,{x:number;y:number}>(),pinch=0;
 let scrollDepth=0;
 const relative=(c:Card)=>({x:wrap(c.x-cam.x,PERIOD.x),y:wrap(c.y-cam.y,PERIOD.y),z:((c.z-cam.z-scrollDepth)%PERIOD.z+PERIOD.z)%PERIOD.z});
 const cancel=()=>{goal=null;flight=null;origin=null;viewing=false;focused=null;label.hidden=true;};
 const focus=(c:Card)=>{
 if(viewing)return;
 const r=relative(c),f=Math.min(W,H)*.85,targetDepth=Math.max(NEAR+85,c.size*f/(Math.min(W,H*16/9)*.86));
 origin={...cam};goal={x:cam.x+r.x,y:cam.y+r.y,z:cam.z+r.z-targetDepth};velocity=zero();focused=c;label.textContent=c.item.title;label.hidden=false;
 if(reduced){cam={...goal};goal=null;viewing=true;select(c.item);wake();return;}
 flight={from:{...cam},to:{...goal},start:performance.now(),duration:520,opening:true};wake();
 };
 const pick=(x:number,y:number)=>{const rect=canvas.getBoundingClientRect();x-=rect.left;y-=rect.top;for(let i=drawn.length-1;i>=0;i--){const p=drawn[i];if(p.opacity>.38&&x>=p.x&&x<=p.x+p.w&&y>=p.y&&y<=p.y+p.h)return p.card;}return null;};
 function resize(){const r=canvas.getBoundingClientRect();W=Math.max(1,r.width);H=Math.max(1,r.height);const dpr=Math.min(devicePixelRatio||1,low?1:1.5,Math.sqrt(1800000/(W*H)));canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);g.setTransform(dpr,0,0,dpr,0,0);}
 function wake(){if(running&&active&&!document.hidden&&!raf){last=performance.now();raf=requestAnimationFrame(frame);}}
 function frame(t:number){raf=0;if(!running||!active||document.hidden)return;const dt=Math.min(.05,Math.max(0,(t-last)/1000));last=t;
 if(flight){const u=clamp((t-flight.start)/flight.duration,0,1),ease=u<.5?4*u*u*u:1-Math.pow(-2*u+2,3)/2;for(const k of axes)cam[k]=flight.from[k]+(flight.to[k]-flight.from[k])*ease;if(u>=1){const opening=flight.opening;flight=null;goal=null;if(opening&&focused){viewing=true;select(focused.item);}else{focused=null;origin=null;label.hidden=true;}}}
 else if(!viewing){for(const k of axes){cam[k]+=velocity[k]*dt;velocity[k]*=Math.exp(-dt*3.5);}if(drift&&!pointers.size)cam.z+=dt*12;cam.z=((cam.z%PERIOD.z)+PERIOD.z)%PERIOD.z;}
 g.globalAlpha=1;g.clearRect(0,0,W,H);
 const f=Math.min(W,H)*.85,projected:Projection[]=[];
 for(const c of cards){const r=relative(c);if(r.z<NEAR||r.z>FAR)continue;const scale=f/r.z,w=c.size*scale,h=w*9/16,x=W/2+r.x*scale-w/2,y=H/2+r.y*scale-h/2;if(x+w<0||x>W||y+h<0||y>H)continue;const opacity=Math.min(1,(r.z-NEAR)/160,(FAR-r.z)/650,.22+Math.pow(1-r.z/FAR,.85)*.9);projected.push({card:c,x,y,w,h,z:r.z,opacity});}
 projected.sort((a,b)=>a.card===focused?1:b.card===focused?-1:b.z-a.z);drawn=projected.slice(-drawLimit);
 if(pending<limit)for(let i=drawn.length-1;i>=0&&pending<limit;i--)loadImage(drawn[i].card.item);
 for(const p of drawn){const {x,y,w,h,card}=p;const flying=flight?.opening?clamp((t-flight.start)/flight.duration,0,1):viewing?1:0;g.globalAlpha=card===focused?Math.max(p.opacity,.95):p.opacity*(1-flying*.48);g.drawImage(card.item.image,x,y,w,h);}
 g.globalAlpha=1;if((!reduced&&!viewing)||flight||pending>0)raf=requestAnimationFrame(frame);
 }
 canvas.addEventListener('pointerdown',e=>{if(!running||viewing||e.button!==0)return;canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});start={x:e.clientX,y:e.clientY};prev={...start};dragged=pointers.size>1;pinch=0;},{signal:listeners.signal});
 canvas.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId)){hover=pick(e.clientX,e.clientY);canvas.style.cursor=hover?'pointer':'grab';return;}pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===2){const [a,b]=[...pointers.values()],dist=Math.hypot(a.x-b.x,a.y-b.y);if(pinch){cancel();cam.z+=(dist-pinch)*7;}pinch=dist;dragged=true;wake();return;}if(!prev||!start)return;if(Math.hypot(e.clientX-start.x,e.clientY-start.y)>5)dragged=true;if(dragged){cancel();const dx=e.clientX-prev.x,dy=e.clientY-prev.y;cam.x-=dx*2.8;if(e.pointerType!=='touch'){cam.y-=dy*2.8;velocity.y=reduced?0:-dy*36;}velocity.x=reduced?0:-dx*36;}prev={x:e.clientX,y:e.clientY};wake();},{signal:listeners.signal});
 function end(e:PointerEvent){if(!pointers.has(e.pointerId))return;const canClick=!dragged&&pointers.size===1&&e.type==='pointerup';pointers.delete(e.pointerId);if(canClick){const c=pick(e.clientX,e.clientY);if(c)focus(c);else cancel();}if(!pointers.size){start=prev=null;pinch=0;}else{const p=[...pointers.values()][0];prev=start=p;dragged=true;}}
 canvas.addEventListener('pointerup',end,{signal:listeners.signal});canvas.addEventListener('pointercancel',end,{signal:listeners.signal});canvas.addEventListener('lostpointercapture',end,{signal:listeners.signal});
 canvas.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();if(viewing)return;cancel();const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?H:1);if(reduced)cam.z+=delta*1.4;else velocity.z=clamp(velocity.z+delta*5,-2500,2500);wake();},{passive:false,signal:listeners.signal});
 canvas.addEventListener('keydown',e=>{const map:Record<string,[keyof Vec,number]>={ArrowLeft:['x',-600],ArrowRight:['x',600],ArrowUp:['y',-600],ArrowDown:['y',600],'+':['z',1000],'-':['z',-1000]};const step=map[e.key];if(step){e.preventDefault();cancel();if(reduced)cam[step[0]]+=step[1]*.2;else velocity[step[0]]+=step[1];}else if(e.key==='Enter'||e.key===' '){e.preventDefault();const nearest=drawn.filter(p=>p.opacity>.38).sort((a,b)=>Math.hypot(a.x+a.w/2-W/2,a.y+a.h/2-H/2)-Math.hypot(b.x+b.w/2-W/2,b.y+b.h/2-H/2))[0];if(nearest)focus(nearest.card);}wake();},{signal:listeners.signal});
 const observer=new ResizeObserver(()=>{if(running){resize();wake();}});observer.observe(canvas);
 const chapter=dialog.closest<HTMLElement>('#previews');
 const updateScroll=()=>{const r=chapter?.getBoundingClientRect()??dialog.getBoundingClientRect();scrollDepth=reduced?0:clamp((innerHeight-r.top)/innerHeight,0,1)*450;wake();};
 const depth=(e:Event)=>{if(viewing)return;const d=Number((e as CustomEvent<number>).detail);if(!Number.isFinite(d))return;cancel();if(reduced)cam.z+=d*1.5;else velocity.z=clamp(velocity.z+d*6,-3200,3200);wake();};
 chapter?.addEventListener('gojet:preview-depth',depth,{signal:listeners.signal});
 const visibility=()=>{if(document.hidden){cancelAnimationFrame(raf);raf=0;}else wake();};
 const io=new IntersectionObserver(([entry])=>{active=entry.isIntersecting;if(active){updateScroll();wake();}else{cancelAnimationFrame(raf);raf=0;}});
 io.observe(canvas);
 document.addEventListener('visibilitychange',visibility,{signal:listeners.signal});
 window.addEventListener('scroll',updateScroll,{passive:true,signal:listeners.signal});
 return {start(){if(running)return;running=true;resize();updateScroll();wake();},stop(){running=false;disposed=true;listeners.abort();observer.disconnect();io.disconnect();for(const photo of requests){photo.onload=null;photo.onerror=null;photo.removeAttribute('src');}requests.clear();cancelAnimationFrame(raf);raf=0;for(const id of pointers.keys())if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);pointers.clear();start=prev=null;pinch=0;velocity=zero();hover=null;cancel();},unfocus(){if(!focused)return false;viewing=false;velocity=zero();if(origin&&!reduced){flight={from:{...cam},to:{...origin},start:performance.now(),duration:420,opening:false};goal={...origin};focused=null;label.hidden=true;}else{if(origin)cam={...origin};cancel();}wake();return true;}};

}
