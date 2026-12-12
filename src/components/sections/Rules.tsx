'use client';
import { Fragment, useRef } from 'react';
import { guideHref } from '@/content/guides';
import { useM, fmt } from '@/i18n';
import { LINKS, PRODUCT } from '@/content/jet';
import { BUST, RULE_PARTS, RULE_VISUALS, ruleSrc, type RulePart } from '@/content/firstRide';
import Words from '../Words';
import { useFirstRide } from '../first-ride/useFirstRide';

/**
 * Capítulo "Primeira corrida" (#regras). Palco sticky com timeline pura e reversível:
 * título na noite → mergulho pelo ponto final até o cérebro → busto vivo (cursor/toque) → seis conexões neurais com os
 * episódios + painel de guias (capacete e links) → papel do Preço.
 * Os fatos são texto estável no DOM (heading + lista); a animação só revela.
 */
export default function Rules() {
  const m = useM();
  const refs = {
    section: useRef<HTMLElement>(null), runway: useRef<HTMLDivElement>(null), stage: useRef<HTMLDivElement>(null),
    cover: useRef<HTMLDivElement>(null), figure: useRef<HTMLDivElement>(null), body: useRef<HTMLDivElement>(null),
    video: useRef<HTMLVideoElement>(null), dive: useRef<HTMLImageElement>(null),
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
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img ref={refs.dive} className="gj-fr__dive" src={BUST.dive.src} alt="" decoding="async" fetchPriority="low" width={3040} height={2240}
                style={{ left: `${BUST.dive.x * 100}%`, top: `${BUST.dive.y * 100}%`, width: `${BUST.dive.w * 100}%`, height: `${BUST.dive.h * 100}%` }} />
            </div>
          </div>

          <div className="gj-fr__entry-light" aria-hidden="true"><i/><b/></div>

          <div ref={refs.viewport} className="gj-fr__viewport">
            <svg ref={refs.wire} className="gj-fr__wire" aria-hidden="true"><defs><linearGradient id="gj-fr-neural-ink" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stopColor="#58baff"/><stop offset="42%" stopColor="#267bdc"/><stop offset="100%" stopColor="#2059ac"/></linearGradient></defs>{rows.map((r, i) => <g key={r.k}><path className="gj-fr__wire-halo" pathLength={1}/><path className="gj-fr__wire-line" pathLength={1}/><path className="gj-fr__wire-pulse" pathLength={1}/><circle className="gj-fr__wire-ring" r="5"/><circle className="gj-fr__wire-node" r="2.5"/></g>)}</svg>
            <ol ref={refs.track} className="gj-fr__track" aria-label={`${m.rules.t1} ${m.rules.t2}`}>
              {rows.map((r, i) => {
                const v = RULE_VISUALS[i];
                const img = v ? ruleSrc(v.file) : null;
                const parts = v ? RULE_PARTS[v.file] : undefined;
                const optical = v?.id === 'idade' || v?.id === 'velocidade';
                const val = fmt(r.v, { kmh: PRODUCT.limitKmh });
                const words = val.split(/\s+/).filter(Boolean);
                return (
                  <li key={r.k} className="gj-fr__ep" data-ep={v?.id ?? i}>
                    {img && <figure className="gj-fr__art" aria-hidden="true" data-layer="art" data-optical={optical ? '' : undefined} data-parts={parts ? '' : undefined}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img className="gj-fr__flat" src={img.src} srcSet={img.srcSet} sizes="(max-width: 700px) 86vw, 50vw" alt="" loading="lazy" decoding="async" width={1600} height={1200} />
                      {parts && <div className="gj-fr__parts">
                        {[parts.ground, ...parts.parts].filter((q): q is RulePart => !!q).map((q) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img key={q.id} className="gj-fr__part" alt="" decoding="async" width={q.w} height={q.h}
                            data-part={q === parts.ground ? 'ground' : q.id} data-src={q.file} data-src800={q.file800}
                            src={optical ? q.file800 : undefined} srcSet={optical && q.file !== q.file800 ? `${q.file800} ${Math.round(q.w / 2)}w, ${q.file} ${q.w}w` : undefined} sizes={optical ? `(max-width: 900px) ${Math.ceil(q.w / parts.w * 86)}vw, ${Math.ceil(q.w / parts.w * 50)}vw` : undefined} loading={optical ? 'lazy' : undefined}
                            data-cx={((q.x + q.w / 2) / parts.w).toFixed(4)} data-cy={((q.y + q.h / 2) / parts.h).toFixed(4)} data-depth={q.depth} data-order={q.order}
                            style={{ left: `${(q.x / parts.w) * 100}%`, top: `${(q.y / parts.h) * 100}%`, width: `${(q.w / parts.w) * 100}%` }} />
                        ))}
                      </div>}
                    </figure>}
                    <div className="gj-fr__copy">
                      <h3>{r.k}</h3>
                      <p className="gj-fr__value" data-text={val} style={{ ['--wn' as string]: words.length }}>
                        {words.map((w, j) => (
                          <Fragment key={j}>{j > 0 && ' '}<span className="gj-fr__w" style={{ ['--wi' as string]: j }}><span className="gj-fr__wi">{w}</span></span></Fragment>
                        ))}
                      </p>
                      <p className="gj-fr__desc">{r.d}</p>
                    </div>
                  </li>
                );
              })}
              <li className="gj-fr__ep gj-fr__guides" data-ep="guias">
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
