'use client';
import { useEffect, useRef, useState } from 'react';
import { ui, writeMotionPreference, type MotionMode } from '@/experience/motion';
import { navigate } from './navigation';
import { track } from '@/lib/analytics';
import { APP, waLink } from '@/content/jet';
import GoJetLogo from './GoJetLogo';
import MenuIdentity from './MenuIdentity';
import { LANGS, initPrefs, setLang, setTheme, useLang, useM, useTheme, type Lang } from '@/i18n';

const SECTIONS = ['produto', 'uso', 'cidades', 'preco', 'ajuda', 'contato'] as const;
const INLINE: Lang[] = ['pt', 'en', 'es'];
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
    langRef.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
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
  const inline = INLINE.includes(lang) ? INLINE : [lang, ...INLINE.slice(0, 2)];

  return (
    <header className="sfh" data-tone={tone}>
      <div className="sfh__bar">
        <div className="sfh__left">
          <div className="sfh__theme" role="radiogroup" aria-label={m.header.theme}>
            <button type="button" role="radio" aria-checked={theme === 'light'} aria-label={m.header.themeLight} className="sfh__dot sfh__dot--light" onClick={() => { setTheme('light'); track('theme', { theme: 'light' }); }} />
            <button type="button" role="radio" aria-checked={theme === 'dark'} aria-label={m.header.themeDark} className="sfh__dot sfh__dot--dark" onClick={() => { setTheme('dark'); track('theme', { theme: 'dark' }); }} />
          </div>
          <div className="sfh__langs" role="radiogroup" aria-label={m.header.language}>
            {inline.map((l) => <button key={l} type="button" role="radio" aria-checked={lang === l} lang={LANGS.find((x) => x.code === l)!.html} className="sfh__lang" onClick={() => chooseLang(l)}>{l.toUpperCase()}</button>)}
          </div>
          <button ref={langBtn} type="button" className="sfh__more" aria-expanded={langs} aria-controls="sfh-langs" aria-label={m.header.more} onClick={() => setLangs((v) => !v)}>
            <span className="sfh__more-code" aria-hidden="true">{lang.toUpperCase()}</span><i aria-hidden="true" />
          </button>
        </div>
        <a href="#top" className="sfh__brand" onClick={(e) => go(e, '#top')} aria-label={m.meta.home}><GoJetLogo /></a>
        <div className="sfh__right">
          <a className="sfh__cta" href={APP.page} target="_blank" rel="noopener noreferrer" onClick={() => track('app_click', { from: 'header' })}>{m.header.download}</a>
          <a className="sfh__wa" href={waLink()} target="_blank" rel="noopener noreferrer" aria-label={m.header.support} title={m.header.support} onClick={() => track('support_click', { from: 'header' })}>
            <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 5.2a10.7 10.7 0 0 0-9.2 16.2L5.4 26.6l5.3-1.4A10.7 10.7 0 1 0 16 5.2Z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /><path d="M12.4 11.2c.3-.6.6-.6.9-.6h.7c.2 0 .5.1.6.5l.9 2.1c.1.3 0 .5-.1.7l-.6.7c-.1.2-.2.4 0 .6.6 1.1 1.8 2.3 3 2.9.2.1.5.1.6-.1l.8-.9c.2-.2.4-.3.7-.2l2 .9c.3.1.4.4.4.6 0 .6-.3 1.4-.9 1.7-.7.4-1.6.6-3-.1-2.3-1-4.3-3-5.3-5.2-.7-1.5-.3-2.5 0-3.1Z" fill="currentColor" /></svg>
          </a>
          <button ref={menuBtn} type="button" className="sfh__burger" aria-haspopup="dialog" aria-expanded={menu} aria-label={m.header.menu} onClick={() => setMenu(true)}><i /><i /></button>
        </div>
      </div>

      {langs && (
        <div ref={langRef} id="sfh-langs" className="sfh__pop" role="radiogroup" aria-label={m.header.language}>
          {LANGS.map((l) => <button key={l.code} type="button" role="radio" aria-checked={lang === l.code} lang={l.html} onClick={() => chooseLang(l.code)}><span>{l.name}</span><small>{l.label}</small></button>)}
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
