'use client';
import {useLang} from '@/i18n';
import ThemeDots from './ThemeDots';
import HeaderRasterLogo from './HeaderRasterLogo';
const BACK={pt:'Voltar',en:'Back',es:'Volver',it:'Indietro',fr:'Retour',de:'Zurück',ja:'戻る',zh:'返回',ko:'뒤로'};
/** Same Solar bar as the landing, in the dialog's own top layer. */
export default function PortalHeader({onBack}:{onBack:()=>void}){
 const lang=useLang();
 return <header className="gj-portal-nav"><div className="sfh__bar"><div className="sfh__left"><button className="gj-portal-back" type="button" onClick={onBack}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5m6-6-6 6 6 6"/></svg>{BACK[lang]}</button></div><span className="sfh__brand" aria-label="GOJET"><HeaderRasterLogo/></span><div className="sfh__right"><ThemeDots/></div></div></header>;
}
