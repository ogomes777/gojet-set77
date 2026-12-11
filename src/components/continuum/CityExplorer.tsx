'use client';
import { useId, useMemo } from 'react';
import { useM, fmt } from '@/i18n';
import { CITIES, UFS, searchCities, hasBike } from '@/content/cities';
import { LINKS } from '@/content/jet';
import { globeUi } from './globeStore';
import { track } from '@/lib/analytics';

/** Busca acessível (teclado/leitor de tela) espelhando o globo: normaliza acentos, filtra por UF, centraliza e abre a página oficial. */
export default function CityExplorer() {
  const m = useM();
  const id = useId();
  const { selected, query, uf, open } = globeUi.useStore((s) => s);
  const list = useMemo(() => searchCities(query, uf), [query, uf]);
  const city = selected >= 0 ? CITIES[selected] : null;
  const choose = (name: string) => { const i = CITIES.findIndex((c) => c.name === name); globeUi.set({ selected: i }); track('city_select', { city: name, from: 'list' }); };
  return (
    <div className="gj-explore" data-open={open}>
      <div className="gj-explore__bar">
        <button type="button" className="gj-explore__toggle" aria-expanded={open} aria-controls={`${id}-panel`} onClick={() => globeUi.set({ open: !open })}>{open ? m.routes.hideList : m.routes.toggle}</button>
        <div className="gj-explore__zoom" role="group" aria-label={m.routes.globe.split('.')[0]}>
          <button type="button" aria-label={m.routes.zoomIn} title={m.routes.zoomIn} onClick={() => globeUi.set((s) => ({ zoomReq: s.zoomReq + 1 }))}>+</button>
          <button type="button" aria-label={m.routes.zoomOut} title={m.routes.zoomOut} onClick={() => globeUi.set((s) => ({ zoomReq: s.zoomReq - 1 }))}>−</button>
          <button type="button" aria-label={m.routes.reset} title={m.routes.reset} onClick={() => globeUi.set((s) => ({ resetReq: s.resetReq + 1, selected: -1 }))}><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.2" /><path d="M2.5 8h11M8 2.5c2 2 2 9 0 11M8 2.5c-2 2-2 9 0 11" fill="none" stroke="currentColor" strokeWidth=".9" /></svg></button>
        </div>
      </div>
      {city && (
        <div className="gj-explore__card" aria-live="polite">
          <p><strong>{city.name}</strong> <span>{city.uf}</span>{city.capital && <small>{m.routes.capital}</small>}{hasBike(city) && <small>{m.routes.bike}</small>}</p>
          <a className="gj-link" href={LINKS.city(city.slug)} target="_blank" rel="noopener noreferrer" onClick={() => track('city_open', { city: city.name })}>{fmt(m.routes.open, { city: city.name })} ↗</a>
          <button type="button" className="gj-explore__x" aria-label={m.header.close} onClick={() => globeUi.set({ selected: -1 })}>×</button>
        </div>
      )}
      <div id={`${id}-panel`} className="gj-explore__panel" hidden={!open}>
        <div className="gj-explore__fields">
          <label><span className="sr-only">{m.routes.search}</span>
            <input type="search" value={query} placeholder={m.routes.searchPh} autoComplete="off" spellCheck={false} onChange={(e) => globeUi.set({ query: e.target.value })} aria-describedby={`${id}-count`} />
          </label>
          <label><span className="sr-only">UF</span>
            <select value={uf} onChange={(e) => globeUi.set({ uf: e.target.value })}>
              <option value="">{m.routes.allUf}</option>
              {UFS.map((u) => <option key={u} value={u}>{u}</option>)}
            </select>
          </label>
        </div>
        <p id={`${id}-count`} className="gj-explore__count" role="status">{list.length ? fmt(m.routes.results, { a: list.length, n: CITIES.length }) : m.routes.none}</p>
        <ul className="gj-explore__list">
          {list.map((c) => (
            <li key={c.ibge}><button type="button" aria-pressed={city?.ibge === c.ibge} onClick={() => choose(c.name)}>{c.name}<small>{c.uf}</small></button></li>
          ))}
        </ul>
      </div>
    </div>
  );
}
