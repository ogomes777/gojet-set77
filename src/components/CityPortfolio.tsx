'use client';
import {useEffect,useRef,useState} from 'react';
import {CITIES,type City} from '@/content/cities';
import {CITY_GUIDES} from '@/content/city-guides';
import outline from '@/content/brazil-outline.json';
import {useLang} from '@/i18n';
import {CityCountText} from './CityScroll';
import CityDepthViewer from './CityDepthViewer';
const UI={
 pt:['Guia da cidade','Ver o acervo','A cidade em movimento','Vídeos da cidade','Locais citados no guia','Planeje pelo mapa do app: os locais abaixo são referências do guia, não uma delimitação da área de circulação atual.','Continue explorando','Imagem anterior','Próxima imagem','Fechar imagem','Fonte','Conteúdo local em português'],
 en:['City guide','View the collection','The city in motion','City videos','Places mentioned in the guide','Plan with the app map: these places are references from the guide, not the current riding boundary.','Keep exploring','Previous image','Next image','Close image','Source','Local content in Portuguese'],
 es:['Guía de la ciudad','Ver la colección','La ciudad en movimiento','Vídeos de la ciudad','Lugares citados en la guía','Planifica con el mapa de la app: estos lugares son referencias de la guía, no el límite actual de circulación.','Sigue explorando','Imagen anterior','Imagen siguiente','Cerrar imagen','Fuente','Contenido local en portugués'],
 it:['Guida della città','Scopri la raccolta','La città in movimento','Video della città','Luoghi citati nella guida','Pianifica con la mappa dell’app: i luoghi sono riferimenti della guida, non i limiti attuali di utilizzo.','Continua a esplorare','Immagine precedente','Immagine successiva','Chiudi immagine','Fonte','Contenuti locali in portoghese'],
 fr:['Guide de la ville','Voir la collection','La ville en mouvement','Vidéos de la ville','Lieux cités dans le guide','Planifiez avec la carte de l’application : ces lieux sont des références du guide, pas les limites actuelles.','Continuer à explorer','Image précédente','Image suivante','Fermer l’image','Source','Contenu local en portugais'],
 de:['Stadtführer','Sammlung ansehen','Die Stadt in Bewegung','Stadtvideos','Orte im Stadtführer','Planen Sie mit der App-Karte: Die Orte sind Referenzen aus dem Stadtführer, keine aktuellen Betriebsgrenzen.','Weiter entdecken','Vorheriges Bild','Nächstes Bild','Bild schließen','Quelle','Lokale Inhalte auf Portugiesisch'],
 ja:['都市ガイド','写真を見る','街の風景','街の動画','ガイドに記載の場所','現在の利用範囲はアプリの地図で確認してください。以下はガイド内の参考地点です。','探索を続ける','前の画像','次の画像','画像を閉じる','出典','現地情報はポルトガル語'],
 zh:['城市指南','查看影像','城市风貌','城市视频','指南中提到的地点','请用应用地图规划行程。以下地点是指南中的参考信息，并非当前运营范围。','继续探索','上一张','下一张','关闭图片','来源','本地内容为葡萄牙语'],
 ko:['도시 가이드','사진 보기','도시의 모습','도시 영상','가이드에 언급된 장소','현재 운영 구역은 앱 지도에서 확인하세요. 아래 장소는 가이드의 참고 지점입니다.','계속 둘러보기','이전 사진','다음 사진','사진 닫기','출처','현지 콘텐츠는 포르투갈어입니다']
} as const;
function CityMap({city}:{city:City}){
 const xy=(lat:number,lon:number)=>[(lon+75)/44*460+20,(7-lat)/42*460+20];const q=xy(city.lat,city.lon);
 return <svg className="gj-city-map" viewBox="0 0 500 500" role="img" aria-label={`${city.name} · ${city.uf}`}><defs><radialGradient id="city-map-glow"><stop stopColor="#8dccff" stopOpacity=".9"/><stop offset="1" stopColor="#8dccff" stopOpacity="0"/></radialGradient></defs>{(outline as number[][][]).map((ring,i)=><path key={i} d={ring.map(([lat,lon],j)=>`${j?'L':'M'}${xy(lat,lon).join(',')}`).join(' ')+'Z'} fill="#28567c55" stroke="#92caff" strokeOpacity=".4" strokeWidth="1.2"/>)}<circle cx={q[0]} cy={q[1]} r="24" fill="url(#city-map-glow)"/><circle cx={q[0]} cy={q[1]} r="4" fill="white"/><text x={q[0]+12} y={q[1]-12} fill="#e8f6ff" fontSize="12">{city.name}</text></svg>;
}
export function CityHeroMedia({city}:{city:City}){
 const photo=CITY_GUIDES[city.slug]?.media.find(m=>m.kind==='image');
 return photo?<img className="gj-city-hero-photo" src={photo.src} alt={photo.alt} width={photo.width} height={photo.height} decoding="async" fetchPriority="high"/>:<CityMap city={city}/>;
}
export function CityGuideIntro({city}:{city:City}){
 const lang=useLang(),guide=CITY_GUIDES[city.slug],u=UI[lang];if(!guide)return null;
 return <section className="gj-city-story" id="city-story"><span className="gj-city-eyebrow">{u[0]} · {city.uf}</span>{lang!=='pt'&&<small>{u[11]}</small>}<p lang="pt-BR"><CityCountText text={guide.summary}/></p>{guide.media.length>0&&<a className="gj-link" href="#city-collection" onClick={e=>{e.preventDefault();document.getElementById('city-collection')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});}}>{u[1]} ↓</a>}</section>;
}
export function CityCollection({city}:{city:City}){
 const lang=useLang(),u=UI[lang],guide=CITY_GUIDES[city.slug],images=guide?.media.filter(m=>m.kind==='image')??[],videos=guide?.media.filter(m=>m.kind==='video')??[];
 const collection=useRef<HTMLElement>(null),lightbox=useRef<HTMLDialogElement>(null),[active,setActive]=useState(-1);
 // Videos are already moving as the scroll-driven reveal starts. Only
 // visible films decode/play; a nested viewer or hidden tab suspends them.
 useEffect(()=>{
  const el=collection.current,root=el?.closest('dialog');if(!el||!root)return;
  const films=Array.from(el.querySelectorAll<HTMLVideoElement>('.gj-city-film-frame video'));
  const visible=new Set<HTMLVideoElement>();
  const mq=matchMedia('(prefers-reduced-motion: reduce)');
  const sync=()=>{for(const v of films){if(!document.hidden&&active<0&&root.open&&visible.has(v)&&!mq.matches&&document.documentElement.dataset.motion!=='reduced'){v.muted=true;if(v.paused)void v.play().catch(()=>{});}else v.pause();}};
  const io=new IntersectionObserver(entries=>{for(const entry of entries){const v=entry.target as HTMLVideoElement;if(entry.isIntersecting)visible.add(v);else visible.delete(v);}sync();},{root,threshold:0.01});
  films.forEach(v=>io.observe(v));document.addEventListener('visibilitychange',sync);mq.addEventListener('change',sync);
  const mo=new MutationObserver(sync);mo.observe(document.documentElement,{attributes:true,attributeFilter:['data-motion']});mo.observe(root,{attributes:true,attributeFilter:['open']});
  return()=>{io.disconnect();mo.disconnect();document.removeEventListener('visibilitychange',sync);mq.removeEventListener('change',sync);films.forEach(v=>v.pause());};
 },[city.slug,active]);
 useEffect(()=>{setActive(-1);lightbox.current?.close();},[city.slug]);
 useEffect(()=>{const d=lightbox.current;if(!d)return;if(active>=0&&!d.open){collection.current?.querySelectorAll('video').forEach(v=>v.pause());d.showModal();}else if(active<0&&d.open)d.close();},[active]);
 const media=[...videos,...images];
 if(!images.length&&!videos.length)return null;
 return <section ref={collection} className="gj-city-collection" id="city-collection"><h2>{u[2]}<em>{city.name}.</em></h2>
 {videos.length>0&&<div className="gj-city-films"><h3>{u[3]} · {city.name}</h3>{videos.map((m,i)=><figure key={m.src} data-city-media="video"><div className="gj-city-media-frame gj-city-film-frame" style={{aspectRatio:m.width+'/'+m.height,width:'min(100%, '+Math.round(70*m.width/m.height)+'svh)'}}><video controls muted loop playsInline preload="metadata" width={m.width} height={m.height} aria-label={m.alt||u[3]+' · '+city.name}><source src={m.src} type="video/mp4"/></video><button className="gj-city-film-expand" type="button" onClick={()=>setActive(i)} aria-label={m.alt+' · '+u[1]} title={u[1]}><svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9 4H4v5m11-5h5v5m0 6v5h-5M4 15v5h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg></button></div><figcaption><span>{String(i+1).padStart(2,'0')} · {city.name}</span><a href={m.source} target="_blank" rel="noopener noreferrer">{m.credit} ↗</a></figcaption></figure>)}</div>}
 {images.length>0&&<div className="gj-city-gallery">{images.map((m,i)=><figure key={m.src} data-city-media="image" data-city-side={i%2===0?'left':'right'}><button className="gj-city-media-frame" type="button" onClick={()=>setActive(i+videos.length)} aria-label={`${m.alt} — ${i+1}/${images.length}`}><img src={m.src} alt={m.alt} width={m.width} height={m.height} loading="lazy" decoding="async"/><span aria-hidden="true">↗</span></button><figcaption><span>{String(i+1+videos.length).padStart(2,'0')} · {city.name}</span><a href={m.source} target="_blank" rel="noopener noreferrer">{m.credit} ↗</a></figcaption></figure>)}</div>}
 <dialog ref={lightbox} className="gj-city-lightbox gj-city-depth-lightbox" onCancel={e=>{e.preventDefault();e.stopPropagation();setActive(-1);}} onClick={e=>{if(e.target===e.currentTarget)setActive(-1);}} aria-label={city.name}>
 {active>=0&&<CityDepthViewer key={city.slug+'-'+active} media={media} initial={active} city={city.name} closeLabel={u[9]} sourceLabel={u[10]} onClose={()=>setActive(-1)}/>}
 </dialog>
 </section>;
}
export function CityPlaces({city}:{city:City}){
 const lang=useLang(),u=UI[lang],areas=CITY_GUIDES[city.slug]?.areas;if(!areas?.length)return null;
 return <section className="gj-city-places"><h2>{u[4]}</h2><div>{areas.map(a=><span key={a}>{a}</span>)}</div><p>{u[5]}</p></section>;
}
export function NearbyCities({city}:{city:City}){
 const u=UI[useLang()];const others=CITIES.filter(c=>c.uf===city.uf&&c!==city).sort((a,b)=>(a.lat-city.lat)**2+(a.lon-city.lon)**2-((b.lat-city.lat)**2+(b.lon-city.lon)**2)).slice(0,4);
 if(!others.length)return null;
 return <section className="gj-city-nearby"><h2>{u[6]}</h2><div>{others.map(c=><button type="button" key={c.slug} onClick={()=>window.dispatchEvent(new CustomEvent('gojet:city',{detail:c.slug}))}><span>{c.uf}</span><strong>{c.name}</strong><i aria-hidden="true">↗</i></button>)}</div></section>;
}
