/**
 * Navegação por âncora (portada de SimFly navigation.ts). Capítulos com revelação por scroll entram 14% adiante,
 * quando o conteúdo já está visível; o foco vai sempre para o título do destino (acessibilidade).
 * Sem Lenis: um único motor de scroll (nativo) — nada de dois donos da posição.
 */
export const ALIAS: Record<string, string> = { produto: 'produto', uso: 'como-usar', cidades: 'rotas-preview', preco: 'preco', ajuda: 'ajuda', contato: 'contato' };
const OFFSET: Record<string, number> = { 'rotas-preview': 0.42 };

/** Gate nativo: CSS limita a altura rolável sem interceptar wheel/touch. Mantém os capítulos montados.
 * Navegação intencional pelo menu continua funcionando; somente scroll passivo fica retido. */
export function syncHeroGate() {
  const locked = document.documentElement.dataset.gjHeroUnlocked !== 'true';
  document.querySelectorAll<HTMLElement>('main > :not(#top)').forEach(el => { el.inert = locked; });
}
export function unlockHero() {
  document.documentElement.dataset.gjHeroUnlocked = 'true';
  syncHeroGate();
  window.dispatchEvent(new Event('gojet:hero-unlocked'));
}
export function navigate(hash: string, opts: { focus?: boolean; behavior?: ScrollBehavior } = {}) {
  const id = hash.replace('#', '');
  const el = document.getElementById(ALIAS[id] ?? id);
  if (!el) return;
  if (id !== 'top') unlockHero();
  const motion = document.documentElement.dataset.motion;
  const isChapter = el.classList.contains('chapter') && motion !== 'reduced';
  const range = el.offsetHeight - window.innerHeight;
  const top = el.getBoundingClientRect().top + window.scrollY + (isChapter && el.id !== 'top' ? Math.max(0, range * (OFFSET[el.id] ?? 0.14)) : 0);
  const reduced=motion==='reduced'||window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top, behavior: reduced?'auto':opts.behavior??'auto' });
  history.replaceState(null, '', `#${id}`);
  if (opts.focus === false) return;
  const target = (el.querySelector('[data-focus-target]') as HTMLElement | null) ?? (document.querySelector(`[data-focus-for="${el.id}"]`) as HTMLElement | null) ?? el;
  const focusIt = (tries = 0) => {
    const ok = (target as HTMLElement & { checkVisibility?: (o?: object) => boolean }).checkVisibility?.({ visibilityProperty: true }) ?? true;
    if (!ok && tries < 12) { window.setTimeout(() => focusIt(tries + 1), 120); return; }
    const t = ok ? target : el;
    if (!t.hasAttribute('tabindex')) t.setAttribute('tabindex', '-1');
    t.focus({ preventScroll: true });
  };
  window.setTimeout(() => focusIt(), 60);
}
