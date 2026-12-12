'use client';
import { useId, useMemo, useEffect, useRef, useState } from 'react';
import { useM, fmt } from '@/i18n';
import { CITIES, UFS, searchCities, hasBike } from '@/content/cities';
import { globeUi } from './globeStore';
import { track } from '@/lib/analytics';

/** Busca acessível (teclado/leitor de tela) espelhando o globo: normaliza acentos, filtra por UF, centraliza e abre a página oficial. */
export default function CityExplorer() {
  const m = useM();
  const id = useId();
  const { selected, query, uf, open } = globeUi.useStore((s) => s);
  const list = useMemo(() => searchCities(query, uf), [query, uf]);
  const city = selected >= 0 ? CITIES[selected] : null;
  const dialog=useRef<HTMLDialogElement>(null), scrollList=useRef<HTMLUListElement>(null);
  const [listProgress,setListProgress]=useState(0);
  const updateProgress=()=>{const el=scrollList.current;if(el)setListProgress(el.scrollTop/Math.max(1,el.scrollHeight-el.clientHeight));};
  useEffect(()=>{setListProgress(0);if(scrollList.current)scrollList.current.scrollTop=0;},[query,uf]);
  useEffect(()=>{const d=dialog.current;if(!d)return;if(open&&!d.open)d.showModal();else if(!open&&d.open)d.close();},[open]);
  const close=()=>globeUi.set({open:false});
  const choose = (name: string) => { const i = CITIES.findIndex((c) => c.name === name); globeUi.set({ selected: i }); track('city_select', { city: name, from: 'list' }); };
  return (
    <div className="gj-explore" data-open={open}>
      <div className="gj-explore__bar">
        <button type="button" className="gj-explore__toggle" aria-label={open ? m.routes.hideList : m.routes.toggle} title={open ? m.routes.hideList : m.routes.toggle} aria-expanded={open} aria-controls={`${id}-panel`} onClick={() => { if(open) globeUi.set({ open: false, selected: -1, query: '', uf: '', resetReq: globeUi.get().resetReq + 1 }); else globeUi.set({ open: true }); }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/></svg>
        </button><span className="gj-explore__summary">{fmt(m.routes.results,{a:CITIES.length,n:CITIES.length})}</span>
      </div>
      <dialog ref={dialog} className="gj-explore-dialog" onCancel={close} onClose={close} aria-label={m.routes.search}>
      <div className="gj-explore-dialog__head"><strong>{m.routes.toggle}</strong><button type="button" aria-label={m.header.close} onClick={close}>×</button></div>
      {city && (
        <div className="gj-explore__card" aria-live="polite">
          <p><strong>{city.name}</strong> <span>{city.uf}</span>{city.capital && <small>{m.routes.capital}</small>}{hasBike(city) && <small>{m.routes.bike}</small>}</p>
          <button key={city.slug} type="button" className="gj-link gj-city-enter" onPointerMove={e=>{const r=e.currentTarget.getBoundingClientRect();e.currentTarget.style.setProperty('--city-pointer',((e.clientX-r.left)/Math.max(1,r.width)*100)+'%');}} onPointerLeave={e=>e.currentTarget.style.removeProperty('--city-pointer')} onClick={()=>{track("city_open",{city:city.name});close();window.dispatchEvent(new CustomEvent("gojet:city",{detail:city.slug}));}}><span className="gj-city-enter__text">{fmt(m.routes.open,{city:city.name})} →</span><span aria-hidden="true" className="gj-city-enter__shine">{fmt(m.routes.open,{city:city.name})} →</span></button>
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
        <div className="gj-city-list-wrap"><ul ref={scrollList} onScroll={updateProgress} className="gj-explore__list" tabIndex={0}>
          {list.map((c) => (
            <li key={c.ibge}><button type="button" aria-pressed={city?.ibge === c.ibge} onClick={() => choose(c.name)}>{c.name}<small>{c.uf}</small></button></li>
          ))}
        </ul><span className="gj-city-list-rail" aria-hidden="true"><i style={{height:"25%",top:`${listProgress*75}%`}}/></span></div>
      </div>
      </dialog>
    </div>
  );
}
