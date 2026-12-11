'use client';
import {useEffect,useRef,useState} from 'react';
import { CITIES, hasBike } from '@/content/cities';
import { APP, LINKS } from '@/content/jet';
import { useM,useLang,fmt } from '@/i18n';
const COPY={
pt:['Explorar','Voltar','Mobilidade na cidade','Onde pegar e estacionar','Preço da corrida','Regras de uso','Como alugar','Fonte oficial','Abra o mapa do Go JET para encontrar patinetes e zonas E.','As tarifas e a área de operação atuais são informadas no app.','Informações gerais da JET; consulte a fonte para regras locais.'],
en:['Explore','Back','Urban mobility','Find and park','Ride price','Riding rules','How to rent','Official source','Open the Go JET map to find scooters and E parking zones.','Current rates and operating area are shown in the app.','General JET guidance; consult the source for local rules.'],
es:['Explorar','Volver','Movilidad urbana','Dónde recoger y aparcar','Precio del viaje','Reglas de uso','Cómo alquilar','Fuente oficial','Abre el mapa de Go JET para encontrar patinetes y zonas E.','Las tarifas y el área de operación se muestran en la app.','Información general de JET; consulta las reglas locales.'],
it:['Esplora','Indietro','Mobilità urbana','Ritiro e parcheggio','Prezzo','Regole','Come noleggiare','Fonte ufficiale','Apri la mappa Go JET per trovare monopattini e zone E.','Tariffe e area operativa sono indicate nell’app.','Indicazioni generali JET; consulta le regole locali.'],
fr:['Explorer','Retour','Mobilité urbaine','Retrait et stationnement','Prix du trajet','Règles','Comment louer','Source officielle','Ouvrez la carte Go JET pour trouver les trottinettes et zones E.','Tarifs et zone de service sont affichés dans l’application.','Conseils généraux JET ; consultez les règles locales.'],
de:['Entdecken','Zurück','Urbane Mobilität','Abholen und parken','Fahrpreis','Regeln','So mieten','Offizielle Quelle','Öffnen Sie die Go JET-Karte für Roller und E-Parkzonen.','Aktuelle Preise und Betriebsgebiete stehen in der App.','Allgemeine JET-Hinweise; lokale Regeln beachten.'],
ja:['探索','戻る','都市の移動','乗車と駐車','料金','利用ルール','借り方','公式情報','Go JETの地図で車両とE駐車ゾーンを確認。','最新料金と利用区域はアプリで確認できます。','JETの一般案内です。現地のルールを確認してください。'],
zh:['探索','返回','城市出行','取车与停车','骑行价格','使用规则','租赁方法','官方来源','打开Go JET地图查找车辆与E停车区。','实时价格和运营区域以应用为准。','JET通用指南，请查看当地规则。'],
ko:['탐색','뒤로','도시 이동','대여 및 주차','요금','이용 규칙','대여 방법','공식 출처','Go JET 지도에서 킥보드와 E 주차 구역을 확인하세요.','현재 요금과 운영 지역은 앱에 표시됩니다.','JET 일반 안내이며 현지 규칙을 확인하세요.']
} as const;
export default function CityPortal(){
 const m=useM(),lang=useLang(),c=COPY[lang],dialog=useRef<HTMLDialogElement>(null),[slug,setSlug]=useState('');const city=CITIES.find(x=>x.slug===slug);
 useEffect(()=>{const read=()=>{const v=location.hash.match(/^#cidade\/(.+)$/)?.[1];setSlug(v&&CITIES.some(x=>x.slug===v)?v:'');};
 const open=(e:Event)=>{const v=(e as CustomEvent<string>).detail;if(CITIES.some(x=>x.slug===v)){history.pushState(null,'','#cidade/'+v);setSlug(v);}};
 window.addEventListener('gojet:city',open);window.addEventListener('popstate',read);window.addEventListener('hashchange',read);read();
 return()=>{window.removeEventListener('gojet:city',open);window.removeEventListener('popstate',read);window.removeEventListener('hashchange',read);};},[]);
 useEffect(()=>{const d=dialog.current;if(!d)return;if(city&&!d.open){d.showModal();d.scrollTop=0;}else if(!city&&d.open)d.close();},[city]);
 const close=()=>{setSlug('');history.replaceState(null,'','#rotas-preview');};
 return <dialog ref={dialog} className="gj-city-portal" onCancel={close} aria-label={city?.name||c[0]}>{city&&<>
 <header><button type="button" onClick={close}>← {c[1]}</button><span>GO<span>JET</span></span><button type="button" aria-label={m.header.close} onClick={close}>×</button></header>
 <div className="gj-city-portal__hero"><div className="gj-city-portal__orbit" aria-hidden="true"/><p>{city.uf} · {city.lat.toFixed(2)}° / {city.lon.toFixed(2)}°</p><h1>{city.name}<em>De JET.</em></h1><p>{c[2]}{hasBike(city)?' · '+m.routes.bike:''}</p><a className="gj-btn gj-btn--solid" href={APP.page} target="_blank" rel="noopener noreferrer">Go JET ↗</a></div>
 <div className="gj-city-portal__body"><section><h2>{c[3]}</h2><p>{c[8]}</p></section><section><h2>{c[4]}</h2><p>{c[9]}</p></section><section><h2>{c[5]}</h2><p>{c[10]}</p><ul>{m.rules.rows.map(r=><li key={r.k}>{fmt(r.v,{kmh:20})}</li>)}</ul></section><section><h2>{c[6]}</h2><ol>{m.howto.steps.map(s=><li key={s.t}><strong>{s.t}</strong><p>{s.d}</p></li>)}</ol></section><p><a href={LINKS.city(city.slug)} target="_blank" rel="noopener noreferrer">{c[7]}: {city.name} ↗</a></p></div>
 </>}</dialog>;
}
