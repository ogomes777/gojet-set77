'use client';
import {guideHref} from '@/content/guides';
import { useEffect, useRef } from 'react';
import { useM, fmt, fmtDate, useLang } from '@/i18n';
import { APP, IDENTITY, LINKS, SUPPORT, waLink, CHECKED_AT, SITE } from '@/content/jet';
import GoJetLogo from '../GoJetLogo';
import { track } from '@/lib/analytics';

/**
 * Contato + rodapé (JetFinale adaptado): no lugar da turbina, a RODA do patinete em close (SVG original: pneu, aro azul
 * de 5 raios duplos, disco de freio), que sobe, acelera com o scroll e desce; o patinete frontal entra de cima e assenta;
 * a assinatura GOJET acende com varredura de brilho nos glifos. Rodapé real com documentos, suporte e créditos.
 */
const C = 500;
const pol = (r: number, a: number) => `${(C + r * Math.cos(a)).toFixed(1)},${(C + r * Math.sin(a)).toFixed(1)}`;
const SPOKES = Array.from({ length: 5 }, (_, i) => {
  const a = (i / 5) * Math.PI * 2, w = 0.11;
  return [a - 0.17, a + 0.17].map((b) => `M${pol(120, b - w * 0.6)} L${pol(300, b - w * 0.35)} L${pol(300, b + w * 0.35)} L${pol(120, b + w * 0.6)} Z`).join(' ');
});
const TREAD = Array.from({ length: 64 }, (_, i) => { const a = (i / 64) * Math.PI * 2; return `M${pol(392, a)} L${pol(452, a + 0.03)}`; }).join(' ');
const DISC = Array.from({ length: 18 }, (_, i) => { const a = (i / 18) * Math.PI * 2; return `M${pol(150, a)} L${pol(190, a + 0.2)}`; }).join(' ');

function Wheel() {
  return (
    <svg viewBox="0 0 1000 1000" className="jf-wheel__svg" aria-hidden="true">
      <defs>
        <radialGradient id="jf-tire" cx="500" cy="500" r="470" gradientUnits="userSpaceOnUse"><stop offset=".78" stopColor="#0b0f16" /><stop offset=".9" stopColor="#1b2230" /><stop offset="1" stopColor="#05070b" /></radialGradient>
        <linearGradient id="jf-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5c93ea" /><stop offset=".45" stopColor="#2059ac" /><stop offset="1" stopColor="#0f3270" /></linearGradient>
        <radialGradient id="jf-hub" cx="470" cy="470" r="120" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#c9d6e8" /><stop offset=".6" stopColor="#6b7a90" /><stop offset="1" stopColor="#2a3342" /></radialGradient>
      </defs>
      <circle cx="500" cy="500" r="470" fill="url(#jf-tire)" />
      <path d={TREAD} stroke="#2a3446" strokeWidth="9" strokeLinecap="round" />
      <circle cx="500" cy="500" r="388" fill="#0d1726" />
      <circle cx="500" cy="500" r="372" fill="none" stroke="url(#jf-rim)" strokeWidth="56" />
      <circle cx="500" cy="500" r="344" fill="none" stroke="#9cc2ff55" strokeWidth="2" />
      {SPOKES.map((d, i) => <path key={i} d={d} fill="url(#jf-rim)" stroke="#8fb9ff66" strokeWidth="2" />)}
      <circle cx="500" cy="500" r="200" fill="none" stroke="#7d8898" strokeWidth="14" />
      <path d={DISC} stroke="#3a4352" strokeWidth="12" strokeLinecap="round" />
      <circle cx="500" cy="500" r="122" fill="url(#jf-rim)" />
      <circle cx="500" cy="500" r="70" fill="url(#jf-hub)" />
      <text x="500" y="512" textAnchor="middle" fontFamily="'GOJET Grotesk', Arial, sans-serif" fontWeight="800" fontSize="36" fill="#eaf3ff" letterSpacing="-1">JET</text>
    </svg>
  );
}

export default function JetFinale() {
  const m = useM(); const lang = useLang();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current; if (!el) return;
    const wheel = el.querySelector<HTMLElement>('.jf-wheel__spin');
    const reducedMq = matchMedia('(prefers-reduced-motion: reduce)');
    const reduced = () => reducedMq.matches || document.documentElement.dataset.motion === 'reduced';
    const clamp = (x: number) => Math.min(1, Math.max(0, x));
    const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
    let raf = 0, visible = false, last = performance.now(), angle = 0, lastP = 0, vel = 0, gust = 0;
    const groups = [el.querySelector<HTMLElement>('.jf-a')!, el.querySelector<HTMLElement>('.jf-b')!];
    const tick = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const vh = innerHeight, r = el.getBoundingClientRect();
      const p = reduced() ? 0.82 : clamp((vh - r.top) / r.height);
      vel += ((p - lastP) / Math.max(dt, 0.001) - vel) * Math.min(1, dt * 6); lastP = p;
      const set = (k: string, v: number) => { const s = v.toFixed(4); if (el.style.getPropertyValue(k) !== s) el.style.setProperty(k, s); };
      set('--rise', smooth(0.02, 0.24, p));
      const target = smooth(0.1, 0.23, p) * (1 - smooth(0.54, 0.72, p));
      gust = reduced() ? target : gust + (target - gust) * Math.min(1, dt * 9);
      set('--spin', gust);
      set('--down', smooth(0.54, 0.72, p));
      set('--front', smooth(0.59, 0.74, p));
      set('--foot', smooth(0.72, 0.88, p));
      set('--glow', smooth(0.74, 0.9, p));
      set('--copy-a', smooth(0.12, 0.26, p) * (1 - smooth(0.5, 0.6, p)));
      if (!reduced() && wheel) {
        const rps = 0.25 + gust * 1.6 + Math.min(2.2, Math.abs(vel) * 8);
        angle = (angle + rps * 360 * dt) % 360;
        wheel.style.transform = `rotate(${angle.toFixed(2)}deg)`;
        set('--blur', clamp((rps - 0.6) / 2));
      }
      groups[0].style.visibility = Number(el.style.getPropertyValue('--copy-a')) < 0.02 ? 'hidden' : '';
      groups[1].style.visibility = reduced() ? '' : Number(el.style.getPropertyValue('--foot')) < 0.02 ? 'hidden' : '';
      if (visible && !document.hidden && !reduced()) raf = requestAnimationFrame(tick);
    };
    const start = () => { if (visible && !document.hidden && !raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); else { cancelAnimationFrame(raf); raf = 0; } }, { rootMargin: '10% 0px' });
    io.observe(el);
    document.addEventListener('visibilitychange', start);
    addEventListener('scroll', start, { passive: true }); addEventListener('resize', start);
    tick(performance.now());
    return () => { io.disconnect(); cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', start); removeEventListener('scroll', start); removeEventListener('resize', start); };
  }, []);

  const r = APP.ratings;
  return (
    <div ref={root} id="contato" className="jf" data-tone="light">
      <div className="jf__stage">
        <p className="jf__giant jf__giant--a" aria-hidden="true">{m.nav.contato}</p>
        <p className="jf__giant jf__giant--b" aria-hidden="true">GOJET</p>
        <div className="jf__wheel" aria-hidden="true"><div className="jf-wheel__spin"><Wheel /></div><i className="jf-wheel__blur" /></div>
        <div className="jf__front" aria-hidden="true"><img src="/product/jet-scooter.webp" alt="" width={481} height={799} decoding="async" loading="lazy" /></div>

        <section className="jf-a" aria-labelledby="contato-title">
          <h2 id="contato-title" className="jf__title" data-focus-target tabIndex={-1}><span>{m.contact.t1}</span> <span className="jf__soft">{m.contact.t2}</span></h2>
          <p className="jf__lede">{m.contact.lede}</p>
          <div className="jf__actions">
            <a className="jf-btn jf-btn--solid" href={APP.ios} target="_blank" rel="noopener noreferrer" onClick={() => track('app_click', { from: 'finale', store: 'ios' })}>{m.contact.ios}</a>
            <a className="jf-btn jf-btn--solid" href={APP.android} target="_blank" rel="noopener noreferrer" onClick={() => track('app_click', { from: 'finale', store: 'android' })}>{m.contact.android}</a>
            <a className="jf-btn" href={waLink()} target="_blank" rel="noopener noreferrer" onClick={() => track('support_click', { from: 'finale' })}>{m.contact.whatsapp}</a>
          </div>
          <p className="jf__fine">{fmt(m.contact.ratings, { ios: r.ios.toLocaleString(lang === 'pt' ? 'pt-BR' : lang), android: r.android.toLocaleString(lang === 'pt' ? 'pt-BR' : lang), date: fmtDate(r.asOf, lang, { month: 'long', year: 'numeric' }) })}</p>
        </section>

        <footer className="jf-b" aria-label="GOJET">
          <p className="jf__eyebrow"><GoJetLogo className="jf__logo" /></p>
          <h2 className="jf__title jf__title--foot"><span className="jf-glow-sweep">{m.footer.tagline}</span></h2>
          <p className="jf__lede">{m.footer.text}</p>
          <nav className="jf__cols" aria-label={m.footer.docs}>
            <div><h3>{m.footer.docs}</h3><ul>
              <li><a href={guideHref(LINKS.terms)} target="_blank" rel="noopener noreferrer">{m.footer.terms}</a></li>
              <li><a href={guideHref(LINKS.privacy)} target="_blank" rel="noopener noreferrer">{m.footer.privacy}</a></li>
              <li><a href={guideHref(LINKS.insurance)} target="_blank" rel="noopener noreferrer">{m.footer.insurance}</a></li>
              <li><a href={guideHref(LINKS.rules)} target="_blank" rel="noopener noreferrer">{m.rules.links.rules}</a></li>
            </ul></div>
            <div><h3>{m.footer.service}</h3><ul>
              <li><a href={guideHref(SUPPORT.help)} target="_blank" rel="noopener noreferrer">{m.help.channels.center}</a></li>
              <li><a href={waLink()} target="_blank" rel="noopener noreferrer">WhatsApp {SUPPORT.whatsappLabel}</a></li>
              <li><a href={`mailto:${SUPPORT.email}`}>{SUPPORT.email}</a></li>
              <li><a href={SUPPORT.telegram} target="_blank" rel="noopener noreferrer">Telegram {SUPPORT.telegramLabel}</a></li>
            </ul></div>
            <div><h3>{m.footer.company}</h3><ul>
              <li><a href={guideHref(LINKS.about)} target="_blank" rel="noopener noreferrer">{m.footer.about}</a></li>
              <li><a href={guideHref(LINKS.news)} target="_blank" rel="noopener noreferrer">{m.footer.news}</a></li>
              <li><a href={guideHref(LINKS.data)} target="_blank" rel="noopener noreferrer">{m.footer.data}</a></li>
              <li><a href={guideHref(LINKS.jobs)} target="_blank" rel="noopener noreferrer">{m.footer.jobs}</a></li>
              <li><a href={guideHref(LINKS.partners)} target="_blank" rel="noopener noreferrer">{m.footer.partners}</a></li>
              <li><a href={IDENTITY.instagram} target="_blank" rel="noopener noreferrer">Instagram</a></li>
            </ul></div>
          </nav>
          <div className="jf__foot">
            <p className="jf__rights">{fmt(m.footer.rights, { cnpj: IDENTITY.cnpj })}</p>
            <p className="jf__credits">{m.footer.credits}</p>
            <p className="jf__concept">{fmt(m.meta.concept, { date: fmtDate(CHECKED_AT, lang) })} <a href={SITE} target="_blank" rel="noopener noreferrer">{m.footer.official} ↗</a></p>
          </div>
        </footer>
      </div>
    </div>
  );
}
