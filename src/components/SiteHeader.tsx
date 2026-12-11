'use client';
import { useEffect, useRef, useState } from 'react';
import { ui, writeMotionPreference, type MotionMode } from '@/experience/motion';
import { navigate } from './navigation';
import { track } from '@/lib/analytics';
import { APP, waLink } from '@/content/jet';
import GoJetLogo from './GoJetLogo';
import MenuIdentity from './MenuIdentity';
import HeaderRasterLogo from './HeaderRasterLogo';
import { LANGS, initPrefs, setLang, setTheme, useLang, useM, useTheme, type Lang } from '@/i18n';

const SECTIONS = ['produto', 'uso', 'cidades', 'preco', 'ajuda', 'contato'] as const;
const FLAGS: Record<Lang, string> = { pt: '🇧🇷', en: '🇬🇧', es: '🇪🇸', it: '🇮🇹', fr: '🇫🇷', de: '🇩🇪', ja: '🇯🇵', zh: '🇨🇳', ko: '🇰🇷' };
const SECTION_IDS: Record<(typeof SECTIONS)[number], string[]> = {
  produto: ['portal', 'produto'], uso: ['como-usar', 'regras'], cidades: ['rotas-preview', 'cidades'], preco: ['preco'], ajuda: ['ajuda'], contato: ['contato'],
};

/**
 * Header portado de SimFly SiteHeader.tsx (V7 cápsula de vidro): tema + idioma à esquerda, marca ao centro,
 * suporte + menu à direita; menu em <dialog> modal (Escape, clique no fundo, foco devolvido, sem scroll duplo).
 */
export default function SiteHeader() {
  const m = useM();
  const lang = useLang();
  const theme = useTheme();
  const motion = ui.useStore((s) => s.motion);
  const webgl = ui.useStore((s) => s.webgl);
  const [menu, setMenu] = useState(false);
  const [closing, setClosing] = useState(false);
  const [langs, setLangs] = useState(false);
  const [search, setSearch] = useState('');
  const [touched, setTouched] = useState(false);
  const touchTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(touchTimer.current), []);
  const [tone, setTone] = useState<'dark' | 'light'>('dark');
  const [current, setCurrent] = useState<string | undefined>();
  const menuRef = useRef<HTMLDialogElement>(null);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const langRef = useRef<HTMLDivElement>(null);
  const langBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => { initPrefs(); }, []);
  // Tom do vidro = cena que está de fato atrás do header (zona dos palcos fixos, senão a seção sob y=40px).
  useEffect(() => {
    const d = document.documentElement;
    let raf = 0;
    const decide = () => {
      raf = 0;
      const zone = d.dataset.gjZone;
      let light = zone === 'light';
      if (!zone) {
        const sec = Array.from(document.querySelectorAll<HTMLElement>('main [data-tone]')).find((s) => { const r = s.getBoundingClientRect(); return r.top <= 40 && r.bottom > 40; });
        light = sec?.dataset.tone === 'light';
      }
      setTone(light ? 'light' : 'dark');
      const y = innerHeight * 0.4;
      const hit = (Object.keys(SECTION_IDS) as (typeof SECTIONS)[number][]).find((k) => SECTION_IDS[k].some((id) => { const r = document.getElementById(id)?.getBoundingClientRect(); return !!r && r.top <= y && r.bottom > y; }));
      setCurrent(hit);
    };
    const queue = () => { if (!raf) raf = requestAnimationFrame(decide); };
    const mo = new MutationObserver(queue);
    mo.observe(d, { attributes: true, attributeFilter: ['data-gj-zone', 'data-theme'] });
    addEventListener('scroll', queue, { passive: true }); addEventListener('resize', queue);
    decide();
    return () => { mo.disconnect(); removeEventListener('scroll', queue); removeEventListener('resize', queue); cancelAnimationFrame(raf); };
  }, []);
  useEffect(() => {
    const d = menuRef.current; if (!d) return;
    if (menu && !d.open) { d.showModal(); document.documentElement.style.overflow = 'hidden'; }
    if (!menu && d.open) d.close();
    if (!menu) document.documentElement.style.overflow = '';
  }, [menu]);
  useEffect(() => {
    if (!closing) return;
    if (!menu) { setClosing(false); return; }
    const t = window.setTimeout(() => { setMenu(false); setClosing(false); }, 240);
    return () => window.clearTimeout(t);
  }, [closing, menu]);
  useEffect(() => {
    if (!langs) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setLangs(false); langBtn.current?.focus(); } };
    const onDown = (e: PointerEvent) => { if (!langRef.current?.contains(e.target as Node) && !langBtn.current?.contains(e.target as Node)) setLangs(false); };
    addEventListener('keydown', onKey); addEventListener('pointerdown', onDown);
    langRef.current?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
    return () => { removeEventListener('keydown', onKey); removeEventListener('pointerdown', onDown); };
  }, [langs]);

  const clearTouchSpin = () => { if (closeBtn.current) delete closeBtn.current.dataset.touchSpin; };
  const trackTouchSpin = (e: React.PointerEvent<HTMLDialogElement>) => {
    if (e.pointerType !== 'touch' || !closeBtn.current || closing) return;
    const b = closeBtn.current, r = b.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (inside) b.dataset.touchSpin = 'true'; else delete b.dataset.touchSpin;
  };
  const closeWithSpin = () => {
    if (closing) return;
    if (motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches) { setMenu(false); return; }
    setClosing(true);
  };
  const go = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    e.preventDefault();
    const wasOpen = menu;
    setMenu(false);
    track('nav', { to: href });
    window.setTimeout(() => navigate(href), wasOpen ? 80 : 0);
  };
  const setMode = (mode: MotionMode) => {
    writeMotionPreference(mode); track('motion_mode', { mode });
    const url = new URL(location.href); url.searchParams.delete('motion'); location.replace(url.toString());
  };
  const chooseLang = (l: Lang) => { setLangs(false); void setLang(l); track('lang', { lang: l }); };
  const norm = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const shownLangs = LANGS.filter((l) => norm(l.name + ' ' + l.code + ' ' + l.label).includes(norm(search)));
  const touchGlass = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') return;
    setTouched(true); window.clearTimeout(touchTimer.current);
    touchTimer.current = window.setTimeout(() => setTouched(false), 1600);
  };

  return (
    <header className="sfh" data-tone={tone}>
      <div className="sfh__bar" data-touched={touched ? 'true' : undefined} data-lang-open={langs ? 'true' : undefined} onPointerDownCapture={touchGlass}>
        <div className="sfh__left">
          <button ref={langBtn} type="button" className="sfh__locale" aria-expanded={langs} aria-controls="sfh-langs" aria-label={m.header.language + ': ' + LANGS.find(x => x.code === lang)!.name} onClick={() => { setSearch(''); setLangs(v => !v); }}>
            <span className="sfh__locale-code" aria-hidden="true">{lang.toUpperCase()}</span>
            <span className={'sfh__flag sfh__flag--' + lang} aria-hidden="true">{FLAGS[lang]}</span>
          </button>
          <button type="button" role="switch" aria-checked={theme === 'dark'} aria-label={m.header.theme + ': ' + (theme === 'dark' ? m.header.themeDark : m.header.themeLight)} className="sfh__switch" data-theme={theme} onClick={() => { const next = theme === 'dark' ? 'light' : 'dark'; setTheme(next); track('theme', { theme: next }); }}>
            <span className="sfh__switch-thumb" aria-hidden="true" />
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="1.5"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.4 15.3A9 9 0 0 1 8.7 3.6 9 9 0 1 0 20.4 15.3Z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/></svg>
          </button>
        </div>
        <a href="#top" className="sfh__brand" onClick={(e) => go(e, '#top')} aria-label={m.meta.home}><HeaderRasterLogo /></a>
        <div className="sfh__right">
          <a className="sfh__app-icon" href={APP.page} target="_blank" rel="noopener noreferrer" aria-label={m.header.download} title={m.header.download} onClick={() => track('app_click', { from: 'header' })}>
            <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="7.5" y="3" width="17" height="26" rx="4"/><path d="M13 6h6M14 26h4"/><circle cx="12.1" cy="20" r="2.1"/><circle cx="20.1" cy="20" r="2.1"/><path d="M12 18h7.1l-2-8h3M17 10h-2"/></svg>
          </a>
          <a className="sfh__contact-icon" href="#contato" aria-label={m.nav.contato} title={m.nav.contato} onClick={(e) => go(e, '#contato')}>
            <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4.5 8.5h23a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-23a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1Z"/><path d="m4 9 10.4 8.2a2.5 2.5 0 0 0 3.2 0L28 9M4 23l8-7.5m16 7.5-8-7.5"/></svg>
          </a>
          <button ref={menuBtn} type="button" className="sfh__burger" aria-haspopup="dialog" aria-expanded={menu} aria-label={m.header.menu} onClick={() => setMenu(true)}><i /><i /></button>
        </div>
      </div>

      {langs && (
        <div ref={langRef} id="sfh-langs" className="sfh__pop sfh__locale-pop" aria-label={m.header.language}>
          <div className="sfh__locale-head"><strong>{m.header.language}</strong><button type="button" aria-label={m.header.close} onClick={() => { setLangs(false); langBtn.current?.focus(); }}>×</button></div>
          <input type="search" value={search} onChange={e => setSearch(e.target.value)} aria-label={m.header.language} placeholder={m.header.language} autoComplete="off" />
          <div className="sfh__locale-list" role="radiogroup" aria-label={m.header.language}>
            {shownLangs.map((l) => <button key={l.code} type="button" role="radio" aria-checked={lang === l.code} lang={l.html} onClick={() => { chooseLang(l.code); langBtn.current?.focus(); }}><span className={'sfh__flag sfh__flag--' + l.code} aria-hidden="true">{FLAGS[l.code]}</span><span>{l.name}</span><small>{l.label}</small></button>)}
          </div>
        </div>
      )}

      <dialog ref={menuRef} className="sfm" aria-label={m.header.menu}
        onClose={() => { clearTouchSpin(); setMenu(false); setClosing(false); menuBtn.current?.focus(); }} onCancel={() => setMenu(false)}
        onPointerDownCapture={trackTouchSpin} onPointerMoveCapture={trackTouchSpin} onPointerUpCapture={clearTouchSpin} onPointerCancelCapture={clearTouchSpin}
        onClick={(e) => { if (e.target === menuRef.current) setMenu(false); }}>
        {menu && <MenuIdentity />}
        <div className="sfm__inner">
          <div className="sfm__top">
            <span className="sfm__logo"><GoJetLogo /></span>
            <button ref={closeBtn} type="button" className="sfh__burger sfh__burger--x" data-closing={closing ? 'true' : undefined} onClick={closeWithSpin} autoFocus aria-label={m.header.close}><span className="sfm__close-glyph" aria-hidden="true"><i /><i /></span></button>
          </div>
          <nav className="sfm__nav" aria-label={m.header.nav}>
            {SECTIONS.map((s, i) => (
              <a key={s} href={`#${s}`} onClick={(e) => go(e, `#${s}`)} aria-current={current === s ? 'true' : undefined} style={{ ['--i' as string]: i } as React.CSSProperties}
                onTouchStart={(e) => { const a = e.currentTarget; a.dataset.roll = 'true'; window.setTimeout(() => { delete a.dataset.roll; }, 900); }}>
                <span className="sfm__dice"><span>{m.nav[s]}</span><span aria-hidden="true">{m.nav[s]}</span></span>
              </a>
            ))}
          </nav>
          <div className="sfm__foot">
            <div className="sfm__app">
              <a href={APP.page} target="_blank" rel="noopener noreferrer" onClick={() => track('app_click', { from: 'menu' })}>{m.header.download}</a>
              <a href={waLink()} target="_blank" rel="noopener noreferrer" onClick={() => track('support_click', { from: 'menu' })}>WhatsApp</a>
            </div>
            <div className="sfm__langs" role="radiogroup" aria-label={m.header.language}>
              {LANGS.map((l) => <button key={l.code} type="button" role="radio" aria-checked={lang === l.code} lang={l.html} onClick={() => chooseLang(l.code)}>{l.name}</button>)}
            </div>
            <div className="sfm__motion" role="radiogroup" aria-label={m.header.motionPrefs}>
              {(['cinematic', 'lite', 'reduced'] as MotionMode[]).map((id) => (
                <button key={id} type="button" role="radio" aria-checked={motion === id} disabled={id === 'cinematic' && !webgl}
                  title={id === 'cinematic' && !webgl ? m.header.modes.webglOff : m.header.modes[`${id}Hint` as const]} onClick={() => motion !== id && setMode(id)}>{m.header.modes[id]}</button>
              ))}
            </div>
          </div>
        </div>
      </dialog>
    </header>
  );
}
