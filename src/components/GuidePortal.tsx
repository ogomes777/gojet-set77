'use client';
import {useEffect,useRef,useState,type AnchorHTMLAttributes} from 'react';
import {GUIDES} from '@/content/guides';
import {CITIES} from '@/content/cities';
import {useM,useLang} from '@/i18n';
import {AppDownloadLink} from './AppDownload';
import {CityCountText,useCityScroll} from './CityScroll';
export function GuideLink({topic,children,...props}:AnchorHTMLAttributes<HTMLAnchorElement>&{topic:string}){
 return <a {...props} href={`#guia/${topic}`} onClick={e=>{props.onClick?.(e);if(!e.defaultPrevented&&!e.metaKey&&!e.ctrlKey){e.preventDefault();window.dispatchEvent(new CustomEvent('gojet:guide',{detail:topic}));}}}>{children}</a>;
}
export function GuideTopics(){const lang=useLang();return <section className="gj-guide-topics"><h2>{lang==='pt'?'Tudo para a próxima viagem.':'Go JET · Guides (PT)'}</h2><div>{GUIDES.map(g=><GuideLink key={g.slug} topic={g.slug}>{g.title}<span aria-hidden="true">↗</span></GuideLink>)}</div></section>;}
export default function GuidePortal(){
 const [slug,setSlug]=useState(''),dialog=useRef<HTMLDialogElement>(null),previous=useRef(''),m=useM(),lang=useLang();const guide=GUIDES.find(g=>g.slug===slug);
 useEffect(()=>{
  const open=(v:string)=>{if(!GUIDES.some(g=>g.slug===v))return;if(!location.hash.startsWith('#guia/'))previous.current=location.hash;history.pushState(null,'','#guia/'+v);setSlug(v);};
  const event=(e:Event)=>open((e as CustomEvent<string>).detail);
  const read=()=>setSlug(location.hash.match(/^#guia\/(.+)$/)?.[1]||'');read();
  const click=(e:MouseEvent)=>{if(e.defaultPrevented||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button!==0)return;const a=(e.target as Element).closest<HTMLAnchorElement>('a[href]');if(!a||a.hasAttribute('data-external-source')||a.closest('.gj-city-gallery,.gj-city-lightbox'))return;const url=new URL(a.href);if(url.origin===location.origin&&url.hash.startsWith('#guia/')){e.preventDefault();open(url.hash.slice(6));return;}if(url.hostname!=='jetshr.com.br')return;const topic=url.pathname.replace(/^\/+|\/+$/g,'');if(GUIDES.some(g=>g.slug===topic)){e.preventDefault();open(topic);}};
  document.addEventListener('click',click,true);window.addEventListener('gojet:guide',event);window.addEventListener('hashchange',read);window.addEventListener('popstate',read);
  return()=>{document.removeEventListener('click',click,true);window.removeEventListener('gojet:guide',event);window.removeEventListener('hashchange',read);window.removeEventListener('popstate',read);};
 },[]);
 useEffect(()=>{const d=dialog.current;if(!d)return;if(guide){if(!d.open)d.showModal();d.scrollTo({top:0,behavior:'instant'});}else if(d.open)d.close();},[guide]);
 useCityScroll(dialog,slug+lang);
 const close=()=>{setSlug('');history.replaceState(null,'',previous.current||'#ajuda');};
 return <dialog ref={dialog} className="gj-city-portal gj-topic-portal" aria-label={guide?.title||'Go JET'} onCancel={close}>{guide&&<><header><button type="button" onClick={close}>← {({pt:'Voltar',en:'Back',es:'Volver',it:'Indietro',fr:'Retour',de:'Zurück',ja:'戻る',zh:'返回',ko:'뒤로'})[lang]}</button><span>GO<span>JET</span></span><button type="button" aria-label={m.header.close} onClick={close}>×</button></header><div className="gj-topic-hero"><span className="gj-city-eyebrow">Go JET · {lang==='pt'?'Guia':'Guide · PT'}</span><h1>{guide.title}</h1><p>{guide.intro}</p><AppDownloadLink className="gj-btn gj-btn--solid">Go JET ↗</AppDownloadLink></div><div className="gj-city-portal__body" data-story-body lang="pt-BR">{guide.sections.map((s,i)=><section key={s.title}><span className="gj-city-eyebrow">{String(i+1).padStart(2,'0')}</span><h2>{s.title}</h2><p><CityCountText text={s.text}/></p></section>)}{guide.slug==='trabalhe-conosco'&&<p><a href="https://careers.jetshr.com.br/" target="_blank" rel="noopener noreferrer">Portal de carreiras ↗</a></p>}{guide.slug==='cidades'&&<section className="gj-guide-directory"><h2>Escolha seu próximo destino.</h2><div>{CITIES.map(c=><button key={c.slug} type="button" onClick={()=>{close();window.dispatchEvent(new CustomEvent('gojet:city',{detail:c.slug}));}}><span>{c.uf}</span>{c.name}<i aria-hidden="true">↗</i></button>)}</div></section>}<p className="gj-guide-source">Resumo editorial · Conferido em {guide.checkedAt}. <a data-external-source href={guide.source} target="_blank" rel="noopener noreferrer">Fonte oficial e documento completo ↗</a></p><GuideTopics/></div></>}</dialog>;
}
