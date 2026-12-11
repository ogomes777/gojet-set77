'use client';
import Help from '../sections/Help';
import UrbanSky from './UrbanSky';
import JetFinale from './JetFinale';

/** FAQ junto ao final. O antigo capítulo de estacionamento não é montado. */
export default function Finale(){
 return <div className="finale"><Help/><div className="gj-finale-contact"><UrbanSky/><JetFinale/></div></div>;
}
