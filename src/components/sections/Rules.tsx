'use client';
import {guideHref} from '@/content/guides';
import { useM, fmt } from '@/i18n';
import { LINKS, PRODUCT } from '@/content/jet';
import Words from '../Words';
import MetricText from '../MetricText';

export default function Rules() {
  const m = useM();
  return (
    <section id="regras" className="gj-section gj-rules" data-tone="dark" data-dark aria-labelledby="regras-title">
      <header className="gj-section__head">
        <h2 id="regras-title" data-focus-target tabIndex={-1}><Words>{m.rules.t1}</Words> <em><Words offset={2}>{m.rules.t2}</Words></em></h2>
      </header>
      <dl className="gj-rules__list">
        {m.rules.rows.map((r) => (
          <div key={r.k} className="gj-rules__row"><dt>{r.k}</dt><dd><strong><MetricText text={fmt(r.v,{kmh:PRODUCT.limitKmh})}/></strong><span>{r.d}</span></dd></div>
        ))}
      </dl>
      <p className="gj-rules__note">{m.rules.helmet}</p>
      <ul className="gj-chips">
        {(['rules', 'parking', 'safety', 'insurance', 'school'] as const).map((k) => (
          <li key={k}><a href={guideHref(LINKS[k])} target="_blank" rel="noopener noreferrer">{m.rules.links[k]} ↗</a></li>
        ))}
      </ul>
    </section>
  );
}
