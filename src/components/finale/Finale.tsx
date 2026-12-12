'use client';
import Help from '../sections/Help';
import UrbanSky from './UrbanSky';
import JetFinale from './JetFinale';
import Previews from './Previews';
import OfficialScooterMotion from './OfficialScooterMotion';

/** Contato → acervo interativo → FAQ → assinatura final. */
export default function Finale(){
 return <div className="finale"><div className="gj-finale-contact"><UrbanSky/><JetFinale act="contact"/></div><div className="gj-finale-tail"><Previews/><Help/><div className="gj-finale-contact gj-finale-footer"><UrbanSky/><JetFinale act="footer"/></div><OfficialScooterMotion/></div></div>;
}
