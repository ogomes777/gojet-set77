'use client';
import {useEffect,useRef,type AnchorHTMLAttributes} from 'react';
import {APP} from '@/content/jet';
import {useM,useLang} from '@/i18n';
export function AppDownloadLink(props:AnchorHTMLAttributes<HTMLAnchorElement>){
 return <a {...props} href={APP.android} data-app-download onClick={e=>{
  props.onClick?.(e);if(e.defaultPrevented)return;
  const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  if(apple){e.preventDefault();window.open(APP.ios,'_blank','noopener,noreferrer');}
  else if(!/Android/i.test(navigator.userAgent)){e.preventDefault();window.dispatchEvent(new Event('gojet:download'));}
 }} target="_blank" rel="noopener noreferrer"/>;
}
function StoreMark({store}:{store:'ios'|'android'}){
 return store==='ios'?<svg className="gj-store-mark" viewBox="0 0 40 40" aria-hidden="true"><rect x="1" y="1" width="38" height="38" rx="10" fill="#1876ec"/><g stroke="white" strokeWidth="3.2" strokeLinecap="round"><path d="m16 9 13 23M23 9 10 32M8 26h17M29 26h3"/></g></svg>:<svg className="gj-store-mark" viewBox="0 0 40 40" aria-hidden="true"><path d="M6 4 23 20 6 36Z" fill="#35a7f2"/><path d="m6 4 24 14-7 2Z" fill="#34c685"/><path d="m23 20 7 2L6 36Z" fill="#fb4d62"/><path d="m23 20 7-2 5 3-5 3Z" fill="#ffd45b"/></svg>;
}
export default function AppDownload(){
 const dialog=useRef<HTMLDialogElement>(null),m=useM(),lang=useLang();
 useEffect(()=>{const open=()=>dialog.current?.showModal();window.addEventListener('gojet:download',open);return()=>window.removeEventListener('gojet:download',open);},[]);
 return <dialog ref={dialog} className="gj-store-dialog" aria-label={m.header.download}><button type="button" className="gj-store-close" onClick={()=>dialog.current?.close()}>{({pt:'Voltar',en:'Back',es:'Volver',it:'Indietro',fr:'Retour',de:'Zurück',ja:'戻る',zh:'返回',ko:'뒤로'})[lang]}</button><span className="gj-city-eyebrow">Go JET</span><h2>{m.header.download}</h2><a className="gj-store-qr" href={APP.page} target="_blank" rel="noopener noreferrer" aria-label={m.header.download}><img src="/product/gojet-app-qr.svg" width={132} height={132} alt={m.header.download}/></a><div><a href={APP.ios} target="_blank" rel="noopener noreferrer"><StoreMark store="ios"/><span>App Store</span><svg className="gj-store-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 18 18 6M6 6h12v12"/></svg></a><a href={APP.android} target="_blank" rel="noopener noreferrer"><StoreMark store="android"/><span>Google Play</span><svg className="gj-store-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 18 18 6M6 6h12v12"/></svg></a></div></dialog>;
}
