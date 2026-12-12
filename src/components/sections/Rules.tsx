'use client';
import { useRef } from 'react';
import { guideHref } from '@/content/guides';
import { useM, fmt } from '@/i18n';
import { LINKS, PRODUCT } from '@/content/jet';
import { BUST, RULE_VISUALS, ruleSrc } from '@/content/firstRide';
import Words from '../Words';
import { useFirstRide } from '../first-ride/useFirstRide';

/**
 * Capítulo "Primeira corrida" (#regras). Palco sticky com timeline pura e reversível:
 * título na noite → mergulho pelo ponto final até o cérebro → busto vivo (cursor/toque) → galeria horizontal com os seis
 * episódios + painel de guias (capacete e links) → papel do Preço.
 * Os fatos são texto estável no DOM (heading + lista); a animação só revela.
 */
export default function Rules() {
  const m = useM();
  const refs = {
    section: useRef<HTMLElement>(null), runway: useRef<HTMLDivElement>(null), stage: useRef<HTMLDivElement>(null),
    cover: useRef<HTMLDivElement>(null), figure: useRef<HTMLDivElement>(null), body: useRef<HTMLDivElement>(null),
    video: useRef<HTMLVideoElement>(null),
    viewport: useRef<HTMLDivElement>(null), track: useRef<HTMLOListElement>(null), wire: useRef<SVGSVGElement>(null),
  };
  useFirstRide(refs);
  const rows = m.rules.rows;
  return (
    <section ref={refs.section} id="regras" className="gj-section gj-fr" data-tone="dark" data-phase="title" aria-labelledby="regras-title">
      <div ref={refs.runway} className="gj-fr__runway">
        <div ref={refs.stage} className="gj-fr__stage">
          <div className="gj-fr__studio" aria-hidden="true"><i className="gj-fr__key" /><i className="gj-fr__rim" /></div>

          <div ref={refs.figure} className="gj-fr__figure" aria-hidden="true">
            <div ref={refs.body} className="gj-fr__body">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="gj-fr__poster" src={BUST.poster} alt="" decoding="async" />
              <video ref={refs.video} className="gj-fr__video" muted playsInline preload="none" disablePictureInPicture disableRemotePlayback tabIndex={-1} />
            </div>
          </div>

          <div ref={refs.viewport} className="gj-fr__viewport">
            <svg ref={refs.wire} className="gj-fr__wire" aria-hidden="true"><path className="gj-fr__wire-line" /><circle className="gj-fr__spark" r="3" /></svg>
            <ol ref={refs.track} className="gj-fr__track" aria-label={`${m.rules.t1} ${m.rules.t2}`}>
              {rows.map((r, i) => {
                const v = RULE_VISUALS[i];
                const img = v ? ruleSrc(v.file) : null;
                const val = fmt(r.v, { kmh: PRODUCT.limitKmh });
                return (
                  <li key={r.k} className="gj-fr__ep" data-ep={v?.id ?? i}>
                    <span className="gj-fr__ghost" aria-hidden="true">{r.k}</span>
                    {img && <figure className="gj-fr__art" aria-hidden="true" data-layer="art">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={img.src} srcSet={img.srcSet} sizes="(max-width: 700px) 86vw, 50vw" alt="" loading="lazy" decoding="async" width={1600} height={1200} />
                    </figure>}
                    <div className="gj-fr__copy">
                      <h3>{r.k}</h3>
                      <p className="gj-fr__value" data-text={val}><span>{val}</span></p>
                      <p className="gj-fr__desc">{r.d}</p>
                    </div>
                  </li>
                );
              })}
              <li className="gj-fr__ep gj-fr__guides" data-ep="guias">
                <span className="gj-fr__ghost" aria-hidden="true">JET</span>
                <div className="gj-fr__copy">
                  <h3>{m.rules.guidesTitle}</h3>
                  <p className="gj-rules__note">{m.rules.helmet}</p>
                </div>
                <ul className="gj-fr__links">
                  {(['rules', 'parking', 'safety', 'insurance', 'school'] as const).map((k) => (
                    <li key={k}><a href={guideHref(LINKS[k])} target="_blank" rel="noopener noreferrer">
                      <strong>{m.rules.links[k]}</strong><span>{m.rules.guides[k]}</span><i aria-hidden="true" />
                    </a></li>
                  ))}
                </ul>
              </li>
            </ol>
          </div>

          <div className="gj-fr__fog" aria-hidden="true" />
          <div ref={refs.cover} className="gj-fr__cover">
            <header className="gj-fr__head">
              <h2 id="regras-title" data-focus-target tabIndex={-1}><Words>{m.rules.t1}</Words> <em><Words offset={2}>{m.rules.t2}</Words></em></h2>
              <p className="gj-fr__kicker">{m.rules.kicker}</p>
            </header>
          </div>

          <p className="gj-fr__hint" aria-hidden="true"><span data-pointer="fine">{m.rules.hintPointer}</span><span data-pointer="coarse">{m.rules.hintTouch}</span></p>
          <div className="gj-fr__rail" aria-hidden="true">{rows.map((r) => <i key={r.k} />)}<i /></div>
        </div>
      </div>
    </section>
  );
}
