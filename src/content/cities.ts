import data from './cities.json';
import { EXTRAS } from './jet';

export interface City { name: string; uf: string; ibge: number; lat: number; lon: number; capital: boolean; slug: string }
export const CITIES: City[] = data.cities;
export const CITIES_AS_OF = data.asOf;
export const COORDINATE_SOURCE = data.coordinateSource;
export const UFS = Array.from(new Set(CITIES.map((c) => c.uf))).sort();

/** Normaliza acentos/caixa para a busca (São → sao). */
export const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

export function searchCities(query: string, uf = ''): City[] {
  const q = norm(query);
  return CITIES.filter((c) => (!uf || c.uf === uf) && (!q || norm(c.name).includes(q) || norm(`${c.name} ${c.uf}`).includes(q)))
    .sort((a, b) => {
      const pa = norm(a.name).startsWith(q) ? 0 : 1, pb = norm(b.name).startsWith(q) ? 0 : 1;
      return pa - pb || a.name.localeCompare(b.name, 'pt-BR');
    });
}

export const hasBike = (c: City) => EXTRAS.bike.cities.includes(c.name);
export const byName = (name: string) => CITIES.find((c) => c.name === name);

/** Cidade-sede por UF (capital quando existe; senão a primeira em ordem alfabética) — âncora dos arcos ilustrativos. */
export const UF_HUB: Record<string, City> = Object.fromEntries(UFS.map((uf) => {
  const list = CITIES.filter((c) => c.uf === uf);
  return [uf, list.find((c) => c.capital) ?? list.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))[0]];
}));
/** Itajaí (SC): primeira cidade da JET (dez/2023) — origem dos arcos ilustrativos. */
export const ORIGIN = CITIES.find((c) => c.name === 'Itajaí')!;
