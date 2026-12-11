'use client';
import { useM } from '@/i18n';
import { LINKS } from '@/content/jet';
import Words from '../Words';
import VideoPlayer from './VideoPlayer';

/** Como alugar: 4 passos (resumo do guia oficial de 10 passos) + vídeo instrucional em seção própria. */
export default function HowTo() {
  const m = useM();
  return (
    <section id="como-usar" className="gj-section gj-howto" data-tone="light" aria-labelledby="como-usar-title">
      <header className="gj-section__head">
        <h2 id="como-usar-title" data-focus-target tabIndex={-1}><Words>{m.howto.t1}</Words> <em><Words offset={2}>{m.howto.t2}</Words></em></h2>
        <p className="gj-lede">{m.howto.lede}</p>
      </header>
      <ol className="gj-steps">
        {m.howto.steps.map((s, i) => (
          <li key={i} className="gj-card gj-step"><span className="gj-step__n" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span><h3>{s.t}</h3><p>{s.d}</p></li>
        ))}
      </ol>
      <VideoPlayer />
      <p className="gj-section__more"><a className="gj-link" href={LINKS.rent} target="_blank" rel="noopener noreferrer">{m.howto.more} ↗</a></p>
    </section>
  );
}
