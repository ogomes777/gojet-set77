'use client';
import {guideHref} from '@/content/guides';
import { useEffect, useRef } from 'react';
import { useM, fmt, fmtDate, useLang } from '@/i18n';
import { APP, IDENTITY, LINKS, SUPPORT, waLink, CHECKED_AT, SITE } from '@/content/jet';
import GoJetLogo from '../GoJetLogo';
import { track } from '@/lib/analytics';

import BrandMark from './BrandMark';
import WheelMacro from './WheelMacro';

/** Contact: the approved scooter asset travels through the scene, followed by the existing footer. */
export default function JetFinale({act}:{act:'contact'|'footer'}) {
  const m = useM(); const lang = useLang();
  const root = useRef<HTMLDivElement>(null);
  const contact=act==='contact';
  useEffect(() => {
    const el = root.current; if (!el) return;
    const reducedMq = matchMedia('(prefers-reduced-motion: reduce)');
    const reduced = () => reducedMq.matches || document.documentElement.dataset.motion === 'reduced';
    const clamp = (x: number) => Math.min(1, Math.max(0, x));
    const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
    let raf = 0, visible = false;
    const a=el.querySelector<HTMLElement>('.jf-a'), b=el.querySelector<HTMLElement>('.jf-b');
    const columns=b?.querySelector<HTMLElement>('.jf__cols'), credits=b?.querySelector<HTMLElement>('.jf__foot');
    const stage=el.querySelector<HTMLElement>('.jf__stage');
    const measure=()=>{if(!contact&&stage){const height=Math.ceil(stage.offsetHeight);if(height>0)el.style.setProperty('--footer-stage-height',height+'px');}};
    const tick = (now: number) => {
      raf = 0;
      void now;
      const vh = innerHeight, r = el.getBoundingClientRect();
      const local=clamp((vh-r.top)/Math.max(1,r.height));
      const p=reduced() ? (contact ? .33 : .82) : contact ? local*.36 : .44+local*.56;
      const set = (k: string, v: number) => { const s = v.toFixed(4); if (el.style.getPropertyValue(k) !== s) el.style.setProperty(k, s); };
      set('--rise', smooth(0.02, 0.29, p));
      set('--down', contact ? 0 : smooth(0.40, 0.56, p));
      set('--front', smooth(0.48, 0.66, p));
      set('--foot', smooth(0.58, 0.79, p));
      set('--glow', smooth(0.63, 0.84, p));
      // One monotonic sweep, reversed only by reversing the page scroll.
      set('--contact-glow', reduced() ? 1 : smooth(.10,.30,p));
      set('--copy-a', reduced() ? 1 : smooth(.08,.24,p));
      if(a) a.style.visibility=Number(el.style.getPropertyValue('--copy-a'))<.02?'hidden':'';
      if(b){
        // Use actual available document travel, not viewport intersection.
        // The compact sticky runway gives each beat its own scroll interval.
        const start=vh*.30, end=vh-r.height;
        const q=reduced()?1:clamp((start-r.top)/Math.max(1,start-end));
        const lead=smooth(.01,.22,q), giant=smooth(.27,.44,q);
        const links=smooth(.58,.77,q), legal=smooth(.82,.99,q);
        set('--foot-lead',lead);set('--foot-giant',giant);set('--foot-links',links);set('--foot-legal',legal);
        set('--scene-light',smooth(.02,.34,q));
        b.style.visibility='';
        b.dataset.live=String(visible&&!document.hidden&&!reduced()&&lead>.2);
        if(columns)columns.inert=links<.02&&!columns.contains(document.activeElement);
        if(credits)credits.inert=legal<.02&&!credits.contains(document.activeElement);
      }else set('--scene-light',reduced()?1:smooth(.04,.29,p));

    };
    const start = () => { if (visible && !document.hidden && !raf) { raf = requestAnimationFrame(tick); } };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); else { cancelAnimationFrame(raf); raf = 0; if(b)b.dataset.live='false'; } }, { rootMargin: '10% 0px' });
    io.observe(el);
    const motionChange = () => {measure();tick(performance.now());};
    reducedMq.addEventListener('change', motionChange);
    const observer = new MutationObserver(motionChange); observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-motion']});
    const visibility=()=>{if(document.hidden){if(b)b.dataset.live='false';}else start();};
    document.addEventListener('visibilitychange', visibility);
    addEventListener('scroll', start, { passive: true }); addEventListener('resize', start);
    measure();
    const ro=new ResizeObserver(()=>{measure();start();});if(stage&&!contact)ro.observe(stage);
    const onResize=()=>{measure();start();};addEventListener('resize',onResize);
    tick(performance.now());
    return () => { ro.disconnect();removeEventListener('resize',onResize);observer.disconnect(); reducedMq.removeEventListener('change', motionChange); io.disconnect(); cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', visibility); removeEventListener('scroll', start); removeEventListener('resize', start); };
  }, [contact]);

  useEffect(() => {
    const el=root.current, actions=el?.querySelector<HTMLElement>('.jf__actions');if(!el||!actions)return;
    const anchors=Array.from(actions.querySelectorAll<HTMLElement>('.jf-brand'));
    let raf=0,x=0,y=0;
    const reset=()=>{for(const link of anchors){link.style.setProperty('--brand-x','0px');link.style.setProperty('--brand-y','0px');link.style.setProperty('--brand-life','0');}};
    const draw=()=>{raf=0;if(matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.dataset.motion==='reduced'){reset();return;}for(const link of anchors){const b=link.getBoundingClientRect(),dx=x-b.left-b.width/2,dy=y-b.top-b.height/2;const k=Math.max(0,1-Math.hypot(dx,dy)/90);link.style.setProperty('--brand-x',String(Math.max(-7,Math.min(7,dx*.13*k)))+'px');link.style.setProperty('--brand-y',String(Math.max(-7,Math.min(7,dy*.13*k))-3*k)+'px');link.style.setProperty('--brand-life',String(k));}};
    const move=(e:PointerEvent)=>{x=e.clientX;y=e.clientY;if(!raf)raf=requestAnimationFrame(draw);};
    const end=()=>{cancelAnimationFrame(raf);raf=0;reset();};
    el.addEventListener('pointermove',move,{passive:true});el.addEventListener('pointerdown',move,{passive:true});el.addEventListener('pointerleave',end);el.addEventListener('pointercancel',end);el.addEventListener('pointerup',end);
    return()=>{end();el.removeEventListener('pointermove',move);el.removeEventListener('pointerdown',move);el.removeEventListener('pointerleave',end);el.removeEventListener('pointercancel',end);el.removeEventListener('pointerup',end);};
  },[]);
  const r = APP.ratings;
  return (
    <div ref={root} id={contact?'contato':'rodape'} className={'jf '+(contact?'jf--contact':'jf--footer')} data-tone="light">
      <div className="jf__stage">
        {contact?<><p className="jf__giant jf__giant--a" aria-hidden="true"><span>{m.nav.contato}</span><span className="jf__outline-glow">{m.nav.contato}</span></p>
        <WheelMacro/>

        <section className="jf-a" aria-labelledby="contato-title">
          <h2 id="contato-title" className="jf__title" data-focus-target tabIndex={-1}><span className="jf-glow-sweep">{m.contact.t1}</span> <span className="jf-glow-sweep">{m.contact.t2}</span></h2>
          <div className="jf__actions">
            <a className="jf-brand" aria-label={m.contact.ios} title={m.contact.ios} href={APP.ios} target="_blank" rel="noopener noreferrer" onClick={() => track('app_click', { from: 'finale', store: 'ios' })}><BrandMark brand="appstore"/></a>
            <a className="jf-brand" aria-label={m.contact.android} title={m.contact.android} href={APP.android} target="_blank" rel="noopener noreferrer" onClick={() => track('app_click', { from: 'finale', store: 'android' })}><BrandMark brand="googleplay"/></a>
            <a className="jf-brand" aria-label={m.contact.whatsapp} title={m.contact.whatsapp} href={waLink()} target="_blank" rel="noopener noreferrer" onClick={() => track('support_click', { from: 'finale' })}><BrandMark brand="whatsapp"/></a>
          </div>
          <p className="jf__fine">{fmt(m.contact.ratings, { ios: r.ios.toLocaleString(lang === 'pt' ? 'pt-BR' : lang), android: r.android.toLocaleString(lang === 'pt' ? 'pt-BR' : lang), date: fmtDate(r.asOf, lang, { month: 'long', year: 'numeric' }) })}</p>
        </section></>:<><p className="jf__giant jf__giant--b" aria-hidden="true">GOJET</p>

        <footer className="jf-b" aria-label="GOJET">
          <p className="jf__eyebrow"><span className="jf__logo-orbit"><GoJetLogo className="jf__logo" /></span></p>
          <h2 className="jf__title jf__title--foot"><span className="jf-glow-sweep jf-glow-loop">{m.footer.tagline}</span></h2>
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
        </footer></>}
      </div>
    </div>
  );
}
