'use client';
import {guideHref} from '@/content/guides';
import { useEffect, useState } from 'react';
import { useM, fmt, fmtDate, fmtNum, useLang } from '@/i18n';
import { PRICE, PROMO, promoActive } from '@/content/jet';
import Words from '../Words';
import MetricText from '../MetricText';
import { track } from '@/lib/analytics';

/** Preço (sem tarifa nacional fixa) + cupom condicional: some sozinho após `reviewBy`; cópia com confirmação REAL. */
export default function Price() {
  const m = useM(); const lang = useLang();
  const [active, setActive] = useState(true);
  const [state, setState] = useState<'idle' | 'ok' | 'fail'>('idle');
  useEffect(() => { setActive(promoActive()); }, []);
  useEffect(() => { if (state === 'idle') return; const t = setTimeout(() => setState('idle'), 4200); return () => clearTimeout(t); }, [state]);
  const copy = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard');
      await navigator.clipboard.writeText(PROMO.code);
      setState('ok'); track('promo_copy');
    } catch { setState('fail'); }
  };
  const price = fmtNum(PRICE.fromPerMinute, lang, { style: 'currency', currency: 'BRL' });
  const checked = fmtDate(PROMO.checkedAt, lang);
  return (
    <section id="preco" className="gj-section gj-price" data-tone="light" aria-labelledby="preco-title">
      <div className="gj-price__grid">
        <div>
          <h2 id="preco-title" data-focus-target tabIndex={-1}><Words>{m.price.t1}</Words> <em><Words offset={1}>{m.price.t2}</Words></em></h2>
          <p className="gj-price__from"><MetricText text={fmt(m.price.from,{price})}/></p>
          <p className="gj-fine">{fmt(m.price.fromNote, { date: fmtDate(PRICE.asOf, lang, { month: 'long', year: 'numeric' }) })}</p>
          <p className="gj-lede">{m.price.p}</p>
          <p className="gj-fine">{m.price.packages}</p>
          <p className="gj-links"><a className="gj-link" href={guideHref(PRICE.page)} target="_blank" rel="noopener noreferrer">{m.price.page} ↗</a> <a className="gj-link" href={guideHref(PRICE.plus)} target="_blank" rel="noopener noreferrer">{m.price.plus} ↗</a></p>
        </div>
        <div id="cupom" className="gj-promo gj-card">
          {active ? (
            <>
              <p className="gj-promo__badge"><MetricText text={fmt(m.promo.badge,{pct:PROMO.percent})}/></p>
              <h3>{m.promo.t}</h3>
              <div className="gj-promo__code">
                <code aria-label={PROMO.code}>{PROMO.code}</code>
                <button type="button" className="gj-btn gj-btn--solid" onClick={copy}>{m.promo.copy}</button>
              </div>
              <p className="gj-promo__status" role="status" data-state={state}>{state === 'ok' ? m.promo.copied : state === 'fail' ? m.promo.copyFail : ''}</p>
              <p>{fmt(m.promo.terms, { code: PROMO.code, pct: PROMO.percent, rides: PROMO.rides, cap: PROMO.capBRL, days: PROMO.days, acts: fmtNum(PROMO.activations, lang) })}</p>
              <p className="gj-fine">{m.promo.how}</p>
              <p className="gj-fine">{fmt(m.promo.checked, { date: checked })} <a className="gj-link" href={guideHref(PROMO.page)} target="_blank" rel="noopener noreferrer">{m.promo.page} ↗</a></p>
            </>
          ) : (
            <>
              <h3>{m.promo.t}</h3>
              <p>{m.promo.ended}</p>
              <a className="gj-btn gj-btn--solid" href={guideHref(PROMO.page)} target="_blank" rel="noopener noreferrer">{m.promo.page} ↗</a>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
