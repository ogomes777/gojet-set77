'use client';
import {useEffect,useRef,useState} from 'react';
import {useCityScroll,CityCountText} from './CityScroll';
import {AppDownloadLink} from './AppDownload';
import PortalHeader from './PortalHeader';
import CityTitle from './CityTitle';
import {GuideLink,GuideTopics} from './GuidePortal';
import {CityHeroMedia,CityGuideIntro,CityCollection,CityPlaces,NearbyCities} from './CityPortfolio';
import { CITIES } from '@/content/cities';
import { LINKS } from '@/content/jet';
import { useM,useLang,fmt,fmtDate } from '@/i18n';
// Official city directory, checked 2026-12-11. Historical dates, not live availability.
const START:Record<string,string>={
'Maceió':'2026-04','Ilhéus':'2025-12','Salvador':'2025-01','Brasília':'2025-01','Anchieta':'2025-12','Guarapari':'2025-06','Serra':'2026-01','Vila Velha':'2024-04','Campo Grande':'2026-07-07','Belo Horizonte':'2026-03','Uberlândia':'2026-11-27','Belém':'2025-08','Curitiba':'2026-07-03','Guaratuba':'2025-12','Londrina':'2024-12','Matinhos':'2025-12','Caruaru':'2026-09','Jaboatão dos Guararapes':'2026-09','Paulista':'2026-07','Recife':'2026-03','Natal':'2025-09','Capão da Canoa':'2026-12-03','Gramado':'2024-10','Porto Alegre':'2024-04','Tramandaí':'2026-12-02','Xangri-lá':'2026-12-04','Balneário Camboriú':'2024-02','Blumenau':'2024-03','Florianópolis':'2024-09','Itajaí':'2023-12','Itapema':'2026-08','Joinville':'2025-12','Palhoça':'2025-11','Porto Belo':'2026-02','Bertioga':'2025-12','Campinas':'2025-02','Campos do Jordão':'2026-01','Caraguatatuba':'2025-08','Guarujá':'2025-07','Ilhabela':'2025-09','Itanhaém':'2025-12','Mongaguá':'2026-09','Osasco':'2026-11-13','Peruíbe':'2026-04','Praia Grande':'2025-04','Ribeirão Pires':'2026-09','Santo André':'2026-04-26','São Bernardo do Campo':'2026-12-06','São José dos Campos':'2024-06','São Paulo':'2025-01','Ubatuba':'2025-10','Aracaju':'2025-03','São Cristóvão':'2026-07'};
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
 const m=useM(),lang=useLang(),c=COPY[lang],dialog=useRef<HTMLDialogElement>(null),[slug,setSlug]=useState('');const previous=useRef('#rotas-preview');const city=CITIES.find(x=>x.slug===slug);
 useEffect(()=>{const read=()=>{if(location.hash.startsWith('#guia/'))return;const v=location.hash.match(/^#cidade\/(.+)$/)?.[1];setSlug(v&&CITIES.some(x=>x.slug===v)?v:'');};
 const open=(e:Event)=>{const v=(e as CustomEvent<string>).detail;if(CITIES.some(x=>x.slug===v)){if(!location.hash.startsWith('#cidade/'))previous.current=location.hash||'#rotas-preview';history.pushState(null,'','#cidade/'+v);setSlug(v);}};
 window.addEventListener('gojet:city',open);window.addEventListener('popstate',read);window.addEventListener('hashchange',read);read();
 return()=>{window.removeEventListener('gojet:city',open);window.removeEventListener('popstate',read);window.removeEventListener('hashchange',read);};},[]);
 useEffect(()=>{const d=dialog.current;if(!d)return;if(city){if(!d.open)d.showModal();d.scrollTo({top:0,behavior:'instant'});d.querySelector<HTMLElement>('h1')?.focus({preventScroll:true});d.querySelectorAll('video').forEach(v=>v.pause());}else if(d.open)d.close();},[city]);
 useCityScroll(dialog,slug+lang);
 const close=()=>{setSlug('');history.replaceState(null,'',previous.current);};
 return <dialog ref={dialog} className="gj-city-portal" onCancel={close} aria-label={city?.name||c[0]}>{city&&<>
 <PortalHeader onBack={close}/>
 <div key={city.slug} className="gj-city-portal__hero"><CityHeroMedia city={city}/><div className="gj-city-hero-shade" aria-hidden="true"/><div className="gj-city-hero-copy"><p>{city.uf} · {city.lat.toFixed(2)}° / {city.lon.toFixed(2)}°</p><CityTitle name={city.name}/><AppDownloadLink className="gj-btn gj-city-app"><span>Go JET</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 18 18 6M6 6h12v12"/></svg></AppDownloadLink></div></div>
 <div className="gj-city-portal__body" data-story-body><CityGuideIntro city={city}/><CityCollection key={city.slug} city={city}/><CityPlaces city={city}/>{START[city.name]&&<section><h2>JET · {fmtDate(START[city.name],lang,{month:'long',year:'numeric'})}</h2>{lang==='pt'&&<p>{['Capão da Canoa','Tramandaí','Xangri-lá','Mongaguá'].includes(city.name)?'Data do retorno da operação, segundo o índice oficial.':'Data de início da operação, segundo o índice oficial.'}</p>}{lang==='pt'&&city.name==='Anchieta'&&<p>Na estreia, em dezembro de 2025, a operação começou na orla, entre o Centro e Ponta dos Castelhanos, com uma frota inicial de 100 patinetes. Consulte as zonas atuais no aplicativo.</p>}{lang==='pt'&&city.name==='Belém'&&<p>Primeira capital do Norte com JET, em agosto de 2025. A página oficial informa limites locais de 20 km/h em ciclovias e 6 km/h em áreas de pedestres. Confira a regulamentação atual antes de sair.</p>}</section>}<section><h2>{c[3]}</h2><p>{c[8]}</p><GuideLink topic="onde-estacionar">{c[0]} ↗</GuideLink></section><section><h2>{c[4]}</h2><p>{c[9]}</p><GuideLink topic="precos">{c[0]} ↗</GuideLink></section><section><h2>{c[5]}</h2><p>{c[10]}</p><ul>{m.rules.rows.map(r=><li key={r.k}><CityCountText text={fmt(r.v,{kmh:20})}/></li>)}</ul></section><section><h2>{c[6]}</h2><ol>{m.howto.steps.map(s=><li key={s.t}><strong>{s.t}</strong><p>{s.d}</p></li>)}</ol></section><GuideTopics/><p><a href={LINKS.city(city.slug)} target="_blank" rel="noopener noreferrer">{c[7]}: {city.name} ↗</a></p><NearbyCities city={city}/></div>
 </>}</dialog>;
}
