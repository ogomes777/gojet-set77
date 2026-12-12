/** Infinite Solar Field: original perspective projection, periodic spatial lattice and inertial camera.
 * Derived from the approved standalone SET77 study. No React or external component.
 */
export type PreviewMedia={title:string;poster:string;src:string;kind:'video'|'image';credit:string;source?:string;alt:string};
type Vec={x:number;y:number;z:number};
type Item=PreviewMedia & {image:HTMLCanvasElement;clip?:HTMLVideoElement};
type Card={id:number;x:number;y:number;z:number;size:number;item:Item};
type Projection={card:Card;x:number;y:number;w:number;h:number;z:number;opacity:number};
const PERIOD={x:3900,y:2550,z:5700},NEAR=90,FAR=5400;
const axes=['x','y','z'] as const;
const zero=():Vec=>({x:0,y:0,z:0});
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const wrap=(x:number,p:number)=>((x+p/2)%p+p)%p-p/2;
const rand=(n:number)=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
const rounded=(g:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number)=>{g.beginPath();g.roundRect(x,y,w,h,Math.min(r,w/2,h/2));};
function thumbnail(source?:HTMLImageElement,video=false){
 const c=document.createElement('canvas');c.width=640;c.height=360;const g=c.getContext('2d')!;
 g.fillStyle='#102b48';g.fillRect(0,0,640,360);
 if(source?.naturalWidth){const s=Math.max(640/source.naturalWidth,360/source.naturalHeight),w=source.naturalWidth*s,h=source.naturalHeight*s;g.drawImage(source,(640-w)/2,(360-h)/2,w,h);}
 const shade=g.createLinearGradient(0,0,0,360);shade.addColorStop(0,'#00000000');shade.addColorStop(1,'#00000030');g.fillStyle=shade;g.fillRect(0,0,640,360);
 if(video){g.fillStyle='#124e91cc';rounded(g,284,157,72,46,11);g.fill();g.fillStyle='#fff';g.beginPath();g.moveTo(312,168);g.lineTo(312,192);g.lineTo(333,180);g.closePath();g.fill();}
 return c;
}
export function mountInfinitePortfolio(dialog:HTMLElement, reduced:boolean, catalog:PreviewMedia[], select:(item:PreviewMedia)=>void, labels:{pause:string;resume:string}){
 const canvas=dialog.querySelector<HTMLCanvasElement>('[data-ip-canvas]')!,ctx=canvas.getContext('2d');
 if(!ctx)throw new Error('Canvas unavailable');
 const g=ctx,label=dialog.querySelector<HTMLElement>('[data-ip-title]')!,motion=dialog.querySelector<HTMLButtonElement>('[data-ip-motion]')!;
 const images:Item[]=catalog.map(m=>{const item:Item={...m,image:thumbnail(undefined,m.kind==='video')};const photo=new Image();photo.decoding='async';photo.onload=()=>{item.image=thumbnail(photo,m.kind==='video');};photo.src=m.poster;return item;});
 const clips=images.filter(i=>i.kind==='video'&&i.src.startsWith('/cities/')).slice(0,2);
 if(!reduced)for(const item of clips){const v=document.createElement('video');v.muted=true;v.loop=true;v.playsInline=true;v.preload='none';v.src=item.src;item.clip=v;}
 let playingClips=false;const playClips=(on:boolean)=>{if(on===playingClips)return;playingClips=on;for(const item of clips){if(on)void item.clip?.play().catch(()=>{});else item.clip?.pause();}};
 const cards:Card[]=Array.from({length:Math.min(150,Math.max(90,images.length*3))},(_,i)=>({id:i,x:(i%6-2.5)*650+(rand(i+11)-.5)*340,y:(Math.floor(i/6)%5-2)*510+(rand(i+91)-.5)*240,z:Math.floor(i/30)*1140+rand(i+174)*1050,size:290+rand(i+221)*200,item:images[i%images.length]}));
 let W=1,H=1,cam=zero(),velocity=zero(),goal:Vec|null=null,focused:Card|null=null,hover:Card|null=null,drawn:Projection[]=[],drift=!reduced,raf=0,last=0,running=false;
 let flight:{from:Vec;to:Vec;start:number;duration:number;opening:boolean}|null=null,origin:Vec|null=null,viewing=false;
 let dragged=false,start:{x:number;y:number}|null=null,prev:{x:number;y:number}|null=null,pointers=new Map<number,{x:number;y:number}>(),pinch=0;
 let backdrop:HTMLCanvasElement|null=null;
 const relative=(c:Card)=>({x:wrap(c.x-cam.x,PERIOD.x),y:wrap(c.y-cam.y,PERIOD.y),z:((c.z-cam.z)%PERIOD.z+PERIOD.z)%PERIOD.z});
 const cancel=()=>{goal=null;flight=null;origin=null;viewing=false;focused=null;label.hidden=true;playClips(running&&drift&&!document.hidden);};
 const focus=(c:Card)=>{
 if(viewing)return;
 const r=relative(c),f=Math.min(W,H)*.85,targetDepth=Math.max(NEAR+85,c.size*f/(Math.min(W,H*16/9)*.86));
 origin={...cam};goal={x:cam.x+r.x,y:cam.y+r.y,z:cam.z+r.z-targetDepth};velocity=zero();focused=c;label.textContent=c.item.title;label.hidden=false;playClips(false);
 if(reduced){cam={...goal};goal=null;viewing=true;select(c.item);return;}
 flight={from:{...cam},to:{...goal},start:performance.now(),duration:950,opening:true};
 };
 const pick=(x:number,y:number)=>{const rect=canvas.getBoundingClientRect();x-=rect.left;y-=rect.top;for(let i=drawn.length-1;i>=0;i--){const p=drawn[i];if(p.opacity>.38&&x>=p.x&&x<=p.x+p.w&&y>=p.y&&y<=p.y+p.h)return p.card;}return null;};
 function resize(){const r=canvas.getBoundingClientRect();W=Math.max(1,r.width);H=Math.max(1,r.height);const dpr=Math.min(devicePixelRatio||1,1.75);canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);g.setTransform(dpr,0,0,dpr,0,0);
 // Render the GOJET optical glass atmosphere once per resize, behind the spatial field.
 const d=Math.min(devicePixelRatio||1,1.75);
 backdrop=document.createElement('canvas');backdrop.width=Math.ceil(W*d);backdrop.height=Math.ceil(H*d);const b=backdrop.getContext('2d')!;b.setTransform(d,0,0,d,0,0);
 const base=b.createLinearGradient(0,0,W,H);base.addColorStop(0,'#0b1c30');base.addColorStop(.49,'#0c2038');base.addColorStop(1,'#050d1b');b.fillStyle=base;b.fillRect(0,0,W,H);
 for(const [x,y,r,col] of [[W*.46,H*.25,Math.max(W,H)*.62,'#2875b94a'],[W*.92,H*.54,Math.max(W,H)*.47,'#2679c52a'],[W*.10,H*.88,Math.max(W,H)*.48,'#184a8d32']] as const){const grad=b.createRadialGradient(x,y,0,x,y,r);grad.addColorStop(0,col);grad.addColorStop(1,'transparent');b.fillStyle=grad;b.fillRect(0,0,W,H);}
 // Smooth optical reflections; no asphalt grid or energy streaks.
 const sheen=b.createLinearGradient(0,0,W,H*.75);sheen.addColorStop(0,'#bce6ff12');sheen.addColorStop(.37,'#a2d7ff00');sheen.addColorStop(.68,'#a2d7ff00');sheen.addColorStop(1,'#6abaff12');b.fillStyle=sheen;b.fillRect(0,0,W,H);
 // Monumental extruded glass lettering, cached at display resolution.
 const size=Math.min(W*.17,H*.22),cx=W/2,ty=H*.065,depth=Math.max(3,size*.038);
 b.save();b.font='900 '+size+'px system-ui';b.textAlign='center';b.textBaseline='top';b.lineJoin='round';
 for(let i=Math.ceil(depth);i>0;i--){b.fillStyle='rgba(9,39,70,.40)';b.strokeStyle='rgba(73,147,213,.10)';b.lineWidth=1;b.fillText('PREVIEWS',cx+i*.45,ty+i);b.strokeText('PREVIEWS',cx+i*.45,ty+i);}
 const glass=b.createLinearGradient(0,ty,0,ty+size);glass.addColorStop(0,'#c6eaff80');glass.addColorStop(.19,'#78bfff39');glass.addColorStop(.48,'#4194d51c');glass.addColorStop(.72,'#91caff43');glass.addColorStop(1,'#215b9b20');b.fillStyle=glass;b.strokeStyle='#b8e2ff80';b.lineWidth=Math.max(.8,size*.006);b.shadowColor='#409cff50';b.shadowBlur=12;b.fillText('PREVIEWS',cx,ty);b.strokeText('PREVIEWS',cx,ty);b.shadowBlur=0;
 b.strokeStyle='#e3f5ff29';b.lineWidth=.7;b.strokeText('PREVIEWS',cx,ty+.7);b.restore();

 }
 function frame(t:number){if(!running)return;const dt=Math.min(.05,Math.max(0,(t-last)/1000));last=t;
 if(flight){const u=clamp((t-flight.start)/flight.duration,0,1),ease=u<.5?4*u*u*u:1-Math.pow(-2*u+2,3)/2;for(const k of axes)cam[k]=flight.from[k]+(flight.to[k]-flight.from[k])*ease;if(u>=1){const opening=flight.opening;flight=null;goal=null;if(opening&&focused){viewing=true;select(focused.item);}else{focused=null;origin=null;label.hidden=true;playClips(drift&&!document.hidden);}}}
 else if(!viewing){for(const k of axes){cam[k]+=velocity[k]*dt;velocity[k]*=Math.exp(-dt*3.5);}if(drift&&!pointers.size)cam.z+=dt*52;}
 g.globalAlpha=1;if(backdrop)g.drawImage(backdrop,0,0,W,H);else{g.fillStyle='#0b1c30';g.fillRect(0,0,W,H);}
 const f=Math.min(W,H)*.85,projected:Projection[]=[];
 for(const c of cards){const r=relative(c);if(r.z<NEAR||r.z>FAR)continue;const scale=f/r.z,w=c.size*scale,h=w*9/16,x=W/2+r.x*scale-w/2,y=H/2+r.y*scale-h/2;if(x+w<0||x>W||y+h<0||y>H)continue;const opacity=Math.min(1,(r.z-NEAR)/160,(FAR-r.z)/650,.22+Math.pow(1-r.z/FAR,.85)*.9);projected.push({card:c,x,y,w,h,z:r.z,opacity});}
 projected.sort((a,b)=>a.card===focused?1:b.card===focused?-1:b.z-a.z);drawn=projected;
 for(const p of projected){const {x,y,w,h,card}=p;const flying=flight?.opening?clamp((t-flight.start)/flight.duration,0,1):viewing?1:0;g.globalAlpha=card===focused?Math.max(p.opacity,.95):p.opacity*(1-flying*.48);g.drawImage(card.item.image,x,y,w,h);const v=card.item.clip;if(v&&v.readyState>=2&&w>150&&!document.hidden){const scale=Math.min(w/v.videoWidth,h/v.videoHeight),vw=v.videoWidth*scale,vh=v.videoHeight*scale;g.fillStyle='#071322';g.fillRect(x,y,w,h);g.drawImage(v,x+(w-vw)/2,y+(h-vh)/2,vw,vh);}if(card===hover||card===focused){g.strokeStyle=card===focused?'#7ccaff':'#ffffffaa';g.lineWidth=1;g.strokeRect(x,y,w,h);}}
 g.globalAlpha=1;raf=requestAnimationFrame(frame);
 }
 function updateMotion(){const action=drift?labels.pause:labels.resume;motion.dataset.playing=String(drift);motion.setAttribute('aria-label',action);motion.title=action;motion.setAttribute('aria-pressed',String(!drift));}
 motion.addEventListener('click',()=>{drift=!drift;updateMotion();playClips(drift&&!viewing&&!flight&&!document.hidden);});updateMotion();
 canvas.addEventListener('pointerdown',e=>{if(!running||viewing||e.button!==0)return;canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});start={x:e.clientX,y:e.clientY};prev={...start};dragged=pointers.size>1;pinch=0;});
 canvas.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId)){hover=pick(e.clientX,e.clientY);canvas.style.cursor=hover?'pointer':'grab';return;}pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===2){const [a,b]=[...pointers.values()],dist=Math.hypot(a.x-b.x,a.y-b.y);if(pinch){cancel();cam.z+=(dist-pinch)*7;}pinch=dist;dragged=true;return;}if(!prev||!start)return;if(Math.hypot(e.clientX-start.x,e.clientY-start.y)>5)dragged=true;if(dragged){cancel();const dx=e.clientX-prev.x,dy=e.clientY-prev.y;cam.x-=dx*2.8;cam.y-=dy*2.8;velocity.x=reduced?0:-dx*36;velocity.y=reduced?0:-dy*36;}prev={x:e.clientX,y:e.clientY};});
 function end(e:PointerEvent){if(!pointers.has(e.pointerId))return;const canClick=!dragged&&pointers.size===1&&e.type==='pointerup';pointers.delete(e.pointerId);if(canClick){const c=pick(e.clientX,e.clientY);if(c)focus(c);else cancel();}if(!pointers.size){start=prev=null;pinch=0;}else{const p=[...pointers.values()][0];prev=start=p;dragged=true;}}
 canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);canvas.addEventListener('lostpointercapture',end);
 canvas.addEventListener('wheel',e=>{if(dialog.dataset.explore!=='true'&&!e.ctrlKey&&!e.metaKey)return;e.preventDefault();cancel();const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?H:1);if(reduced)cam.z+=delta*1.4;else velocity.z=clamp(velocity.z+delta*5,-2500,2500);},{passive:false});
 canvas.addEventListener('keydown',e=>{const map:Record<string,[keyof Vec,number]>={ArrowLeft:['x',-600],ArrowRight:['x',600],ArrowUp:['y',-600],ArrowDown:['y',600],'+':['z',1000],'-':['z',-1000]};const step=map[e.key];if(step){e.preventDefault();cancel();if(reduced)cam[step[0]]+=step[1]*.2;else velocity[step[0]]+=step[1];}else if(e.key==='Enter'||e.key===' '){e.preventDefault();const nearest=drawn.filter(p=>p.opacity>.38).sort((a,b)=>Math.hypot(a.x+a.w/2-W/2,a.y+a.h/2-H/2)-Math.hypot(b.x+b.w/2-W/2,b.y+b.h/2-H/2))[0];if(nearest)focus(nearest.card);}});
 const observer=new ResizeObserver(()=>{if(running)resize();});observer.observe(canvas);
 const visibility=()=>{playClips(running&&drift&&!viewing&&!flight&&!document.hidden);};document.addEventListener('visibilitychange',visibility);
 return {start(){if(running)return;running=true;resize();last=performance.now();playClips(drift&&!document.hidden);raf=requestAnimationFrame(frame);},stop(){running=false;playClips(false);document.removeEventListener('visibilitychange',visibility);observer.disconnect();for(const item of clips){if(item.clip){item.clip.removeAttribute('src');item.clip.load();}}cancelAnimationFrame(raf);raf=0;for(const id of pointers.keys())if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);pointers.clear();start=prev=null;pinch=0;velocity=zero();hover=null;cancel();},unfocus(){if(!focused)return false;viewing=false;velocity=zero();if(origin&&!reduced){flight={from:{...cam},to:{...origin},start:performance.now(),duration:650,opening:false};goal={...origin};focused=null;label.hidden=true;}else{if(origin)cam={...origin};cancel();}return true;}};
}
