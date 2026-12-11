import SiteHeader from '@/components/SiteHeader';
import ExperienceRoot from '@/components/ExperienceRoot';
import SkipLink from '@/components/SkipLink';
import GoJetHero from '@/components/hero/GoJetHero';
import Continuum from '@/components/continuum/Continuum';
import Product from '@/components/sections/Product';
import HowTo from '@/components/sections/HowTo';
import Rules from '@/components/sections/Rules';
import Price from '@/components/sections/Price';
import Help from '@/components/sections/Help';
import Finale from '@/components/finale/Finale';
import GameSection from '@/components/game/GameSection';
import '@/styles/game.css';

/**
 * Ordem dos capítulos (MAPA.md): hero → continuum (papel claro → globo das cidades) → produto → como usar + vídeo →
 * regras → preço/cupom → ajuda → final (céu urbano: estacione na sua cidade → contato + rodapé).
 */
export default function Page() {
  return (
    <>
      <SkipLink />
      <ExperienceRoot />
      <SiteHeader />
      <main id="main">
        <section id="top" className="chapter gj-hero" data-tone="dark" aria-labelledby="hero-title">
          <div className="chapter__sticky"><GoJetHero /></div>
        </section>
        <Continuum />
        <Product />
        <HowTo />
        <Rules />
        <Price />
        <Help />
        <GameSection />
        <Finale />
      </main>
    </>
  );
}
