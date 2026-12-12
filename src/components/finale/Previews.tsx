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
 return <div ref={world} className="gj-previews__world" onKeyDown={e=>{if(e.key==='Escape'&&selected)back();}} onContextMenu={e=>{if(e.target instanceof Element&&e.target.closest("canvas,img,video"))e.preventDefault();}} onDragStart={e=>{if(e.target instanceof Element&&e.target.closest("canvas,img,video"))e.preventDefault();}}>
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
 const section=useRef<HTMLElement>(null),[near,setNear]=useState(false);
 useEffect(()=>{const el=section.current;if(!el)return;const io=new IntersectionObserver(([entry])=>{if(entry.isIntersecting){setNear(true);io.disconnect();}},{rootMargin:'65% 0px'});io.observe(el);return()=>io.disconnect();},[]);
 return <section ref={section} id="previews" className="gj-previews-chapter" data-tone="light" aria-label={u[6]}><div className="gj-previews gj-previews--inline">{near?<World u={u}/>:<h2 className="gj-previews__placeholder">Previews</h2>}<a href="#ajuda" className="gj-previews__next" aria-label={nextLabel} title={nextLabel} onClick={e=>{e.preventDefault();navigate('#ajuda');}}><svg viewBox="0 0 24 28" width="24" height="28" fill="none" aria-hidden="true"><path d="M12 4v18m-7-7 7 7 7-7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/></svg></a></div></section>;
}
