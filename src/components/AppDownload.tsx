'use client';
import {useEffect,useRef,type AnchorHTMLAttributes} from 'react';
import {APP} from '@/content/jet';
import {useM} from '@/i18n';
export function AppDownloadLink(props:AnchorHTMLAttributes<HTMLAnchorElement>){
 return <a {...props} href={APP.android} data-app-download onClick={e=>{
  props.onClick?.(e);if(e.defaultPrevented)return;
  const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  if(apple){e.preventDefault();window.open(APP.ios,'_blank','noopener,noreferrer');}
  else if(!/Android/i.test(navigator.userAgent)){e.preventDefault();window.dispatchEvent(new Event('gojet:download'));}
 }} target="_blank" rel="noopener noreferrer"/>;
}
export default function AppDownload(){
 const dialog=useRef<HTMLDialogElement>(null),m=useM();
 useEffect(()=>{const open=()=>dialog.current?.showModal();window.addEventListener('gojet:download',open);return()=>window.removeEventListener('gojet:download',open);},[]);
 return <dialog ref={dialog} className="gj-store-dialog" aria-label={m.header.download}><button type="button" className="gj-store-close" onClick={()=>dialog.current?.close()} aria-label={m.header.close}>×</button><span className="gj-city-eyebrow">Go JET</span><h2>{m.header.download}</h2><div><a href={APP.ios} target="_blank" rel="noopener noreferrer">App Store <span>↗</span></a><a href={APP.android} target="_blank" rel="noopener noreferrer">Google Play <span>↗</span></a></div></dialog>;
}
