'use client';
import {setTheme,useTheme,useM,useLang} from '@/i18n';
import HeaderRasterLogo from './HeaderRasterLogo';
const BACK={pt:'Voltar',en:'Back',es:'Volver',it:'Indietro',fr:'Retour',de:'Zurück',ja:'戻る',zh:'返回',ko:'뒤로'};
/** Same Solar bar as the landing, in the dialog's own top layer. */
export default function PortalHeader({onBack}:{onBack:()=>void}){
 const theme=useTheme(),m=useM(),lang=useLang();
 return <header className="gj-portal-nav"><div className="sfh__bar"><div className="sfh__left"><button className="gj-portal-back" type="button" onClick={onBack}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5m6-6-6 6 6 6"/></svg>{BACK[lang]}</button></div><span className="sfh__brand" aria-label="GOJET"><HeaderRasterLogo/></span><div className="sfh__right"><button type="button" role="switch" aria-checked={theme==='dark'} aria-label={m.header.theme+': '+(theme==='dark'?m.header.themeDark:m.header.themeLight)} className="sfh__switch" data-theme={theme} onClick={()=>setTheme(theme==='dark'?'light':'dark')}><span className="sfh__switch-thumb" aria-hidden="true"/><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="1.5"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.4 15.3A9 9 0 0 1 8.7 3.6 9 9 0 1 0 20.4 15.3Z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/></svg></button></div></div></header>;
}
