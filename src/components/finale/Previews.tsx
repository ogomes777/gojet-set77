'use client';
import {useEffect,useRef,useState} from 'react';
import {CITY_GUIDES} from '@/content/city-guides';
import {CITIES} from '@/content/cities';
import {useLang} from '@/i18n';
import {navigate} from '../navigation';
import type {PreviewMedia} from './preview-engine';

const UI={
 pt:['Abrir previews','Pausar deriva','Ativar deriva','Reiniciar','Fechar','Arraste para explorar · Scroll ou pinça para mergulhar · Toque para abrir','Acervo de imagens e vídeos','Fonte','Voltar à galeria','Filme GOJET','Como usar'],
 en:['Open previews','Pause drift','Resume drift','Reset','Close','Drag to explore · Scroll or pinch to dive · Tap to open','Photo and video collection','Source','Back to gallery','GOJET film','How to ride'],
 es:['Abrir previews','Pausar deriva','Activar deriva','Reiniciar','Cerrar','Arrastra para explorar · Desplaza o pellizca para acercar · Toca para abrir','Colección de imágenes y vídeos','Fuente','Volver a la galería','Película GOJET','Cómo usar'],
 it:['Apri previews','Pausa deriva','Riprendi deriva','Riavvia','Chiudi','Trascina per esplorare · Scorri o pizzica · Tocca per aprire','Raccolta di foto e video','Fonte','Torna alla galleria','Film GOJET','Come usare'],
 fr:['Ouvrir previews','Pause dérive','Reprendre dérive','Réinitialiser','Fermer','Glissez pour explorer · Défilez ou pincez · Touchez pour ouvrir','Collection photo et vidéo','Source','Retour à la galerie','Film GOJET','Comment utiliser'],
 de:['Previews öffnen','Drift pausieren','Drift fortsetzen','Zurücksetzen','Schließen','Ziehen zum Erkunden · Scrollen oder zoomen · Tippen zum Öffnen','Foto- und Videosammlung','Quelle','Zurück zur Galerie','GOJET-Film','Anleitung'],
 ja:['プレビューを開く','移動を停止','移動を再開','リセット','閉じる','ドラッグで探索 · スクロールやピンチでズーム · タップで開く','写真と動画','出典','ギャラリーに戻る','GOJET 映像','使い方'],
 zh:['打开预览','暂停漂移','恢复漂移','重置','关闭','拖动探索 · 滚动或捏合缩放 · 点击打开','照片和视频','来源','返回图库','GOJET 影片','使用指南'],
 ko:['미리보기 열기','이동 일시정지','이동 재개','초기화','닫기','드래그로 탐색 · 스크롤 또는 핀치 확대 · 탭하여 열기','사진 및 영상','출처','갤러리로 돌아가기','GOJET 영상','이용 안내']
} as const;
type Labels=typeof UI[keyof typeof UI];
function catalog(u:Labels):PreviewMedia[]{
 const videos:PreviewMedia[]=[],photos:PreviewMedia[]=[];
 for(const [slug,guide] of Object.entries(CITY_GUIDES)){
  const name=CITIES.find(c=>c.slug===slug)?.name||slug;const poster=guide.media.find(m=>m.kind==='image')?.src;
  for(const m of guide.media){if(!m.src||!poster)continue;const item:PreviewMedia={title:name,kind:m.kind,src:m.src,poster:m.kind==='image'?m.src:poster,credit:m.credit,source:m.source,alt:m.alt};(m.kind==='video'?videos:photos).push(item);}
 }
 return [...videos,{title:u[9],kind:'video',src:'/media/hero-1080.mp4',poster:'/media/hero-poster.webp',credit:'SET77 Labs · JET',alt:u[9]},{title:u[10],kind:'video',src:'/media/jet-como-usar-1080.mp4',poster:'/media/jet-como-usar-poster.webp',credit:'Acervo JET',alt:u[10]},...photos];
}
function World({u}:{u:Labels}){
 const returnToWorld=useRef<(()=>boolean)|null>(null);
 const world=useRef<HTMLDivElement>(null),playerClose=useRef<HTMLButtonElement>(null),[selected,setSelected]=useState<PreviewMedia|null>(null),[ready,setReady]=useState(false),[failed,setFailed]=useState(false);
 useEffect(()=>{let stopped=false,stop:(()=>void)|undefined;const el=world.current;if(!el)return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.dataset.motion==='reduced';
 import('./preview-engine').then(({mountInfinitePortfolio})=>{if(stopped)return;const motor=mountInfinitePortfolio(el,reduced,catalog(u),setSelected);stop=motor.stop;returnToWorld.current=motor.unfocus;motor.start();setReady(true);}).catch(()=>{if(!stopped)setFailed(true);});
 return()=>{stopped=true;returnToWorld.current=null;stop?.();};},[u]);
 useEffect(()=>{if(selected)playerClose.current?.focus();},[selected]);
 const back=()=>{returnToWorld.current?.();setSelected(null);world.current?.querySelector('canvas')?.focus({preventScroll:true});};
 return <div ref={world} className="gj-previews__world" data-viewing={selected?'true':'false'} onKeyDown={e=>{if(e.key==='Escape'&&selected)back();}} onContextMenu={e=>{if(e.target instanceof Element&&e.target.closest("canvas,img,video"))e.preventDefault();}} onDragStart={e=>{if(e.target instanceof Element&&e.target.closest("canvas,img,video"))e.preventDefault();}}>
  <div className="gj-previews__field"><canvas data-ip-canvas tabIndex={0} aria-label={u[5]}/></div>
  <header className="gj-previews__header"><h2 id="gj-previews-title">Previews</h2></header>
  <p data-ip-title hidden className="sr-only"/>
  {!ready&&!failed&&<p className="gj-previews__loading">Previews…</p>}
  {failed&&<div className="gj-previews__fallback">{catalog(u).map(m=><button type="button" key={m.src} onClick={()=>setSelected(m)}><img src={m.poster} alt={m.alt} loading="lazy" draggable={false}/><span>{m.title}</span></button>)}</div>}
  {selected&&<div className="gj-previews__viewer" onClick={back} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();e.preventDefault();back();}}}><div className="gj-previews__media" onClick={e=>e.stopPropagation()}><div className="gj-previews__media-frame"><button ref={playerClose} type="button" className="gj-previews__back" onClick={back} aria-label={u[8]} title={u[8]}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg></button>{selected.kind==='video'?<video key={selected.src} src={selected.src} poster={selected.poster} controls controlsList="nodownload noremoteplayback" disablePictureInPicture disableRemotePlayback autoPlay muted playsInline draggable={false}/>:<img src={selected.src} alt={selected.alt} draggable={false}/>}</div><p>{selected.title} <small>{selected.credit}{selected.source&&<> · <a data-external-source href={selected.source} target="_blank" rel="noopener noreferrer">{u[7]} ↗</a></>}</small></p></div></div>}
 </div>;
}
export default function Previews(){
 const lang=useLang(),u=UI[lang as keyof typeof UI]||UI.pt;
 const nextLabel=({pt:'Continuar para perguntas frequentes',en:'Continue to FAQ',es:'Continuar a preguntas frecuentes',it:'Continua alle FAQ',fr:'Continuer vers la FAQ',de:'Weiter zu den FAQ',ja:'よくある質問へ',zh:'继续前往常见问题',ko:'자주 묻는 질문으로 이동'} as const)[lang]||'Continue to FAQ';
 const section=useRef<HTMLElement>(null),stage=useRef<HTMLDivElement>(null),[near,setNear]=useState(false),[full,setFull]=useState(false);
 const release=useRef<()=>void>(()=>{});
 const fullLabel=({pt:'Tela cheia',en:'Full screen',es:'Pantalla completa',it:'Schermo intero',fr:'Plein écran',de:'Vollbild',ja:'全画面',zh:'全屏',ko:'전체 화면'} as const)[lang]||'Full screen';
 const closeFullLabel=({pt:'Sair da tela cheia',en:'Exit full screen',es:'Salir de pantalla completa',it:'Esci da schermo intero',fr:'Quitter le plein écran',de:'Vollbild verlassen',ja:'全画面を終了',zh:'退出全屏',ko:'전체 화면 종료'} as const)[lang]||'Exit full screen';
 const exitFull=async()=>{if(document.fullscreenElement===stage.current){try{await document.exitFullscreen();}catch{/* CSS fallback below */}}setFull(false);};
 const toggleFull=async()=>{const el=stage.current;if(!el)return;if(full){await exitFull();return;}section.current?.dispatchEvent(new Event('gojet:preview-engage'));setFull(true);try{if(el.requestFullscreen)await el.requestFullscreen();}catch{/* CSS immersive fallback on mobile */}};
 const advance=()=>{release.current();void exitFull().then(()=>navigate('#ajuda'));};
 useEffect(()=>{const onChange=()=>{if(!document.fullscreenElement)setFull(false);};document.addEventListener('fullscreenchange',onChange);return()=>document.removeEventListener('fullscreenchange',onChange);},[]);
 useEffect(()=>{if(full)document.documentElement.dataset.previewFull='true';else delete document.documentElement.dataset.previewFull;return()=>{delete document.documentElement.dataset.previewFull;};},[full]);
 useEffect(()=>{
  const el=section.current;if(!el)return;
  let locked=false,ignoreUntil=0,lastY=window.scrollY,lastTouch:number|null=null,lastIntent=0;
  const red=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.dataset.motion==='reduced';
  const anchor=()=>el.getBoundingClientRect().top+window.scrollY;
  const unlock=()=>{locked=false;delete el.dataset.engaged;ignoreUntil=performance.now()+1000;};
  release.current=unlock;
  const lock=()=>{if(red()||locked)return;locked=true;el.dataset.engaged='true';setNear(true);window.scrollTo({top:anchor(),behavior:'instant' as ScrollBehavior});};
  const send=(delta:number)=>{if(!el.querySelector('[data-viewing=true]'))el.dispatchEvent(new CustomEvent('gojet:preview-depth',{detail:delta}));};
  const inGate=(delta:number)=>{const r=el.getBoundingClientRect();return r.top>=-4&&r.top<=Math.max(4,Math.min(innerHeight*.75,Math.max(0,delta)))&&r.bottom>=innerHeight-4;};
  const wheel=(e:WheelEvent)=>{if(red()||e.ctrlKey||e.metaKey||performance.now()<ignoreUntil)return;
    if(e.target instanceof Element&&e.target.closest('dialog,.sfh,.gj-previews__viewer'))return;
    const d=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?innerHeight:1);lastIntent=performance.now();
    if(!locked&&d>0&&inGate(d))lock();
    if(locked){e.preventDefault();send(d);}
  };
  const touchStart=(e:TouchEvent)=>{lastTouch=e.touches[0]?.clientY??null;lastIntent=performance.now();};
  const touchMove=(e:TouchEvent)=>{const y=e.touches[0]?.clientY;if(y===undefined||lastTouch===null)return;const d=lastTouch-y;lastTouch=y;lastIntent=performance.now();if(red()||performance.now()<ignoreUntil)return;
    if(e.target instanceof Element&&e.target.closest('dialog,.sfh,.gj-previews__viewer'))return;
    if(!locked&&d>0&&inGate(d))lock();
    if(locked){if(e.cancelable)e.preventDefault();if(e.touches.length===1)send(d*1.55);}
  };
  const onScroll=()=>{const y=window.scrollY,r=el.getBoundingClientRect(),down=y>lastY;lastY=y;
    if(red()){if(locked)unlock();return;}
    if(locked){if(Math.abs(r.top)>innerHeight*.6){unlock();return;}if(Math.abs(r.top)>2)window.scrollTo({top:anchor(),behavior:'instant' as ScrollBehavior});return;}
    if(down&&performance.now()-lastIntent<900&&performance.now()>ignoreUntil&&r.top<=1&&r.top>-innerHeight*.65)lock();
  };
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){if(document.documentElement.dataset.previewFull==='true'){setFull(false);return;}if(locked&&!el.querySelector('[data-viewing=true]'))el.querySelector<HTMLElement>('.gj-previews__next')?.focus({preventScroll:true});return;}
    if(e.target instanceof Element&&e.target.closest('button,a,input,textarea,select,dialog,canvas'))return;
    const d=({ArrowDown:80,ArrowUp:-80,PageDown:innerHeight*.7,PageUp:-innerHeight*.7,' ':innerHeight*.65} as Record<string,number>)[e.key];
    if(!d||red()||performance.now()<ignoreUntil)return;lastIntent=performance.now();if(!locked&&d>0&&inGate(d))lock();if(locked){e.preventDefault();send(e.shiftKey&&e.key===' '?-d:d);}
  };
  const onNavigate=()=>unlock();
  window.addEventListener('wheel',wheel,{passive:false});window.addEventListener('touchstart',touchStart,{passive:true});window.addEventListener('touchmove',touchMove,{passive:false});window.addEventListener('scroll',onScroll,{passive:true});window.addEventListener('keydown',key);window.addEventListener('gojet:navigate',onNavigate);el.addEventListener('gojet:preview-engage',lock);
  return()=>{unlock();release.current=()=>{};window.removeEventListener('wheel',wheel);window.removeEventListener('touchstart',touchStart);window.removeEventListener('touchmove',touchMove);window.removeEventListener('scroll',onScroll);window.removeEventListener('keydown',key);window.removeEventListener('gojet:navigate',onNavigate);el.removeEventListener('gojet:preview-engage',lock);};
 },[]);
 useEffect(()=>{const el=section.current;if(!el)return;const io=new IntersectionObserver(([entry])=>{if(entry.isIntersecting){setNear(true);io.disconnect();}},{rootMargin:'65% 0px'});io.observe(el);return()=>io.disconnect();},[]);
 return <section ref={section} id="previews" className="gj-previews-chapter" data-tone="light" aria-label={u[6]}><div ref={stage} className="gj-previews gj-previews--inline" data-full={full?'true':'false'}>{near?<World u={u}/>:<h2 className="gj-previews__placeholder">Previews</h2>}<a href="#ajuda" className="gj-previews__next" aria-label={nextLabel} title={nextLabel} onClick={e=>{e.preventDefault();advance();}}><svg viewBox="0 0 24 28" width="24" height="28" fill="none" aria-hidden="true"><path d="M12 4v18m-7-7 7 7 7-7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/></svg></a><button type="button" className="gj-previews__full" aria-label={full?closeFullLabel:fullLabel} title={full?closeFullLabel:fullLabel} aria-pressed={full} onClick={()=>void toggleFull()}><svg viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true"><path d={full?'M4 9h5V4m6 0v5h5m0 6h-5v5M9 20v-5H4':'M9 4H4v5m11-5h5v5m0 6v5h-5M4 15v5h5'} stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/></svg></button></div></section>;
}
