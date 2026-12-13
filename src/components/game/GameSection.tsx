'use client';
import Link from 'next/link';
import { useLang } from '@/i18n';
import { gameCopy } from '@/game/copy';
export default function GameSection(){
  const lang=useLang(),m=gameCopy(lang);
  return <section id="game" className="flow-section" data-tone="dark" aria-labelledby="game-title">
    <div className="flow-section__copy"><span className="flow-eyebrow">GOJET FLOW / PLAY THE CITY</span><h2 id="game-title" tabIndex={-1} data-focus-target>{m.title}</h2><p>{m.intro}</p><Link href="/play" className="flow-button">{m.play} GOJET FLOW <span>↗</span></Link><small>{m.noInstall}</small></div>
    <Link href="/play" className="flow-section__art" aria-label={m.play+' GOJET FLOW'}><div className="flow-section__sky"/><div className="flow-section__city"><i/><i/><i/><i/><i/></div><div className="flow-section__road"><i/><i/></div><img src="/product/jet-scooter.webp" alt="" loading="lazy" width={760} height={760}/><span className="flow-section__coin">◈</span><b className="flow-section__art-label">THE CITY<br/>IS YOURS.<small>∞ / GOJET FLOW</small></b><span className="flow-section__play">↗</span></Link>
  </section>;
}
