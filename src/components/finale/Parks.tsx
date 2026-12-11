'use client';
import {guideHref} from '@/content/guides';
import { useEffect, useRef } from 'react';
import { useM, fmt, fmtDate, useLang } from '@/i18n';
import { CITY_GROUPS, LINKS, NUMBERS } from '@/content/jet';
import { byName } from '@/content/cities';
import Words from '../Words';
import { track } from '@/lib/analytics';

/**
 * Adaptação de WantedFlight: três patinetes vistos de cima entram grandes pela rua, fazem a curva e ESTACIONAM no topo
 * do próprio card (a zona E). Trajetórias Bézier recalculadas a cada quadro a partir da posição real de cada card.
 */
const ORDER = ['popular', 'beach', 'recent'] as const;
const PLAN = {
  popular: { t0: 0.06, t1: 0.56, w0: 0.5, p: [[-0.3, 1.2], [0.2, 0.62], [0.12, 0.2]] },
  beach: { t0: 0.18, t1: 0.66, w0: 0.42, p: [[-0.25, 0.78], [0.62, 0.95], [0.48, 0.2]] },
  recent: { t0: 0.28, t1: 0.74, w0: 0.38, p: [[1.3, 1.05], [1.05, 0.3], [0.86, 0.18]] },
} as const;

export default function Parks() {
  const m = useM(); const lang = useLang();
  const sec = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = sec.current; if (!root) return;
    const section = root.closest<HTMLElement>('#cidades')!;
    const stage = root.querySelector<HTMLElement>('.gj-pk__stage')!;
    const items = ORDER.map((k) => ({ k, el: root.querySelector<HTMLElement>(`.gj-scoot[data-k="${k}"]`)!, trail: root.querySelector<HTMLElement>(`.gj-scoot[data-k="${k}"] .gj-scoot__trail`)!, slot: root.querySelector<HTMLElement>(`.gj-pcard[data-k="${k}"] .gj-pcard__slot`)! }));
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const clamp = (x: number) => Math.min(1, Math.max(0, x));
    const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
    const bez = (a: number, b: number, c: number, d: number, t: number) => { const u = 1 - t; return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d; };
    const dbez = (a: number, b: number, c: number, d: number, t: number) => { const u = 1 - t; return 3 * u * u * (b - a) + 6 * u * t * (c - b) + 3 * t * t * (d - c); };
    const AR = 691 / 1400;
    let raf = 0, visible = false;
    const draw = () => {
      raf = 0;
      const vh = innerHeight, r = section.getBoundingClientRect();
      const p = reduced.matches || document.documentElement.dataset.motion === 'reduced' ? 1 : clamp(-r.top / Math.max(1, r.height - vh));
      const sr = stage.getBoundingClientRect(), W = sr.width, H = sr.height;
      root.style.setProperty('--title-in', smooth(0, 0.2, p).toFixed(4));
      root.style.setProperty('--cards-in', smooth(0.4, 0.7, p).toFixed(4));
      for (const it of items) {
        const cfg = PLAN[it.k];
        const t = ease(clamp((p - cfg.t0) / (cfg.t1 - cfg.t0)));
        const sb = it.slot.getBoundingClientRect();
        const ew = Math.min(sb.width * 0.82, sb.height / AR), ex = sb.left - sr.left + sb.width / 2, ey = sb.top - sr.top + sb.height / 2;
        const xs = [cfg.p[0][0] * W, cfg.p[1][0] * W, cfg.p[2][0] * W, ex], ys = [cfg.p[0][1] * H, cfg.p[1][1] * H, cfg.p[2][1] * H, ey];
        const x = bez(xs[0], xs[1], xs[2], xs[3], t), y = bez(ys[0], ys[1], ys[2], ys[3], t);
        const w = Math.min(cfg.w0 * W, 520) + (ew - Math.min(cfg.w0 * W, 520)) * smooth(0.3, 1, t);
        const dx = dbez(xs[0], xs[1], xs[2], xs[3], t), dy = dbez(ys[0], ys[1], ys[2], ys[3], t);
        // estaciona alinhado ao card (ângulo → 0 no fim)
        const ang = t >= 1 ? 0 : (Math.atan2(dy, dx) * 180) / Math.PI * (1 - smooth(0.78, 1, t));
        const moving = t > 0 && t < 1 ? 1 - smooth(0.8, 1, t) : 0;
        const sc = w / 1000;
        it.el.style.transform = `translate3d(${(x - 500).toFixed(1)}px, ${(y - 500 * AR).toFixed(1)}px, 0) rotate(${ang.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
        it.el.style.opacity = t <= 0 ? '0' : String(Math.min(1, t * 6));
        it.el.dataset.parked = String(t >= 1);
        it.trail.style.opacity = (moving * 0.85).toFixed(3);
      }
    };
    const queue = () => { if (!raf && visible) raf = requestAnimationFrame(draw); };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) queue(); }, { rootMargin: '30% 0px' });
    io.observe(section);
    addEventListener('scroll', queue, { passive: true }); addEventListener('resize', queue);
    visible = true; draw();
    return () => { io.disconnect(); cancelAnimationFrame(raf); removeEventListener('scroll', queue); removeEventListener('resize', queue); };
  }, []);
  const latest = fmtDate(NUMBERS.latest.date, lang);
  return (
    <div ref={sec} className="gj-pk">
      <div className="gj-pk__stage">
        <div className="gj-pk__head">
          <h2 id="cidades-title" className="gj-pk__title" data-focus-target tabIndex={-1}><span className="gj-pk__l"><Words>{m.parks.t1}</Words></span> <span className="gj-pk__r"><Words offset={1}>{m.parks.t2}</Words></span></h2>
          <p className="gj-pk__lede">{m.parks.lede}</p>
        </div>
        <ul className="gj-pk__cards">
          {ORDER.map((k) => (
            <li key={k} className="gj-pcard" data-k={k}>
              <span className="gj-pcard__slot" aria-hidden="true"><i>E</i></span>
              <span className="gj-pcard__kind">{m.parks.cards[k].kind}</span>
              <p className="gj-pcard__line">{fmt(m.parks.cards[k].line, { date: latest })}</p>
              <ul className="gj-pcard__cities">
                {CITY_GROUPS[k].map((name) => { const c = byName(name); return c ? <li key={name}><a href={`#cidade/${c.slug}`} onClick={(e) => {e.preventDefault();track("city_open",{city:name,from:"parks"});window.dispatchEvent(new CustomEvent("gojet:city",{detail:c.slug}));}}>{name}<small>{c.uf}</small></a></li> : null; })}
              </ul>
            </li>
          ))}
        </ul>
        <p className="gj-pk__cta"><a className="gj-btn" href={guideHref(LINKS.cities)} target="_blank" rel="noopener noreferrer">{m.parks.cta} ↗</a></p>
        {ORDER.map((k) => (
          <div key={k} className="gj-scoot" data-k={k} aria-hidden="true">
            <span className="gj-scoot__trail" />
            <img src="/product/jet-top-90.webp" alt="" width={1400} height={691} decoding="async" loading="lazy" draggable={false} />
          </div>
        ))}
      </div>
    </div>
  );
}
