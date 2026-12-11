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
 * título na noite → portal pelas letras → busto vivo (cursor/toque) → foco no cérebro → galeria de seis episódios → papel do Preço.
 * Os fatos são texto estável no DOM (heading + lista); a animação só revela.
 */
export default function Rules() {
  const m = useM();
  const refs = {
    section: useRef<HTMLElement>(null), runway: useRef<HTMLDivElement>(null), stage: useRef<HTMLDivElement>(null),
    cover: useRef<HTMLDivElement>(null), figure: useRef<HTMLDivElement>(null), body: useRef<HTMLDivElement>(null),
    video: useRef<HTMLVideoElement>(null), pulse: useRef<HTMLVideoElement>(null),
    viewport: useRef<HTMLDivElement>(null), track: useRef<HTMLOListElement>(null), wire: useRef<SVGSVGElement>(null),
  };
  useFirstRide(refs);
  const rows = m.rules.rows;
  return (
    <section ref={refs.section} id="regras" className="gj-section gj-fr" data-tone="dark" data-phase="title" aria-labelledby="regras-title">
      <div ref={refs.runway} className="gj-fr__runway">
        <div ref={refs.stage} className="gj-fr__stage">
          <div className="gj-fr__studio" aria-hidden="true"><i className="gj-fr__key" /><i className="gj-fr__rim" /><i className="gj-fr__streak" /></div>

          <div ref={refs.figure} className="gj-fr__figure" aria-hidden="true">
            <div ref={refs.body} className="gj-fr__body">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="gj-fr__poster" src={BUST.poster} alt="" decoding="async" />
              <video ref={refs.video} className="gj-fr__video" muted playsInline preload="none" disablePictureInPicture disableRemotePlayback tabIndex={-1} />
              <video ref={refs.pulse} className="gj-fr__pulse" muted playsInline preload="none" disablePictureInPicture disableRemotePlayback tabIndex={-1} />
            </div>
          </div>

          <div ref={refs.viewport} className="gj-fr__viewport">
            <svg ref={refs.wire} className="gj-fr__wire" aria-hidden="true"><path className="gj-fr__wire-glow" /><path className="gj-fr__wire-line" /><circle className="gj-fr__spark" r="5" /></svg>
            <ol ref={refs.track} className="gj-fr__track" aria-label={`${m.rules.t1} ${m.rules.t2}`}>
              {rows.map((r, i) => {
                const v = RULE_VISUALS[i];
                const img = v ? ruleSrc(v.file) : null;
                return (
                  <li key={r.k} className="gj-fr__ep" data-ep={v?.id ?? i}>
                    <span className="gj-fr__ghost" aria-hidden="true">{r.k}</span>
                    {img && <figure className="gj-fr__art" aria-hidden="true">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={img.src} srcSet={img.srcSet} sizes="(max-width: 700px) 86vw, 50vw" alt="" loading="lazy" decoding="async" width={1600} height={1200} />
                    </figure>}
                    <div className="gj-fr__copy">
                      <span className="gj-fr__idx" aria-hidden="true">{String(i + 1).padStart(2, '0')}<small>/{String(rows.length).padStart(2, '0')}</small></span>
                      <h3>{r.k}</h3>
                      <p className="gj-fr__value"><span>{fmt(r.v, { kmh: PRODUCT.limitKmh })}</span></p>
                      <p className="gj-fr__desc">{r.d}</p>
                    </div>
                  </li>
                );
              })}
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
          <div className="gj-fr__rail" aria-hidden="true">{rows.map((r) => <i key={r.k} />)}</div>
        </div>
      </div>

      <div className="gj-fr__after">
        <p className="gj-rules__note">{m.rules.helmet}</p>
        <ul className="gj-chips">
          {(['rules', 'parking', 'safety', 'insurance', 'school'] as const).map((k) => (
            <li key={k}><a href={guideHref(LINKS[k])} target="_blank" rel="noopener noreferrer">{m.rules.links[k]} ↗</a></li>
          ))}
        </ul>
      </div>
    </section>
  );
}
