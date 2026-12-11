'use client';
import UrbanSky from './UrbanSky';
import Parks from './Parks';
import JetFinale from './JetFinale';

/** Final contínuo: céu urbano sticky por baixo de “Estacione na sua cidade”, contato e rodapé. */
export default function Finale() {
  return (
    <div className="finale">
      <UrbanSky />
      <section id="cidades" className="gj-parks" data-tone="light" aria-labelledby="cidades-title"><Parks /></section>
      <JetFinale />
    </div>
  );
}
