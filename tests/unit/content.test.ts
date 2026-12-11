import { describe, expect, it } from 'vitest';
import { CITIES, UFS, searchCities, norm, UF_HUB, ORIGIN, hasBike } from '@/content/cities';
import { NUMBERS, PROMO, promoActive, LINKS, CITY_GROUPS, EXTRAS } from '@/content/jet';
import data from '@/content/cities.json';

describe('cidades (fonte: jetshr.com.br/cidades, 07/12/2026)', () => {
  it('tem as 53 cidades em 14 estados, como a contagem oficial', () => {
    expect(CITIES).toHaveLength(NUMBERS.cities);
    expect(UFS).toHaveLength(NUMBERS.states);
  });
  it('cada cidade tem código IBGE, coordenadas no Brasil e slug oficial únicos', () => {
    const ibge = new Set(CITIES.map((c) => c.ibge)), slugs = new Set(CITIES.map((c) => c.slug));
    expect(ibge.size).toBe(53); expect(slugs.size).toBe(53);
    for (const c of CITIES) {
      expect(c.lat).toBeGreaterThan(-34); expect(c.lat).toBeLessThan(6);
      expect(c.lon).toBeGreaterThan(-74); expect(c.lon).toBeLessThan(-34);
      expect(LINKS.city(c.slug)).toMatch(/^https:\/\/jetshr\.com\.br\/cidades\/[a-z0-9-]+\/$/);
    }
    expect(data.sourceUrl).toContain('jetshr.com.br');
  });
  it('busca ignora acentos e caixa', () => {
    expect(norm('São Bernardo')).toBe('sao bernardo');
    expect(searchCities('sao bernardo').map((c) => c.name)).toContain('São Bernardo do Campo');
    expect(searchCities('MACEIO').map((c) => c.name)).toEqual(['Maceió']);
    expect(searchCities('itajai')[0].name).toBe('Itajaí');
  });
  it('filtra por UF e combina UF + texto', () => {
    const sc = searchCities('', 'SC');
    expect(sc.length).toBeGreaterThan(3); expect(sc.every((c) => c.uf === 'SC')).toBe(true);
    expect(searchCities('bal', 'SC').map((c) => c.name)).toEqual(['Balneário Camboriú']);
    expect(searchCities('zzzz')).toHaveLength(0);
  });
  it('grupos da home e cidades com bicicleta existem na lista', () => {
    for (const n of [...CITY_GROUPS.popular, ...CITY_GROUPS.beach, ...CITY_GROUPS.recent, ...EXTRAS.bike.cities]) expect(CITIES.some((c) => c.name === n)).toBe(true);
    expect(CITIES.filter(hasBike)).toHaveLength(8);
  });
  it('arcos ilustrativos partem de Itajaí para uma sede por UF', () => {
    expect(ORIGIN.name).toBe('Itajaí');
    expect(Object.keys(UF_HUB)).toHaveLength(14);
  });
});

describe('promoção expirável', () => {
  it('fica ativa até reviewBy (fim do dia, horário de Brasília) e some depois', () => {
    expect(promoActive(new Date('2026-12-11T12:00:00-03:00'))).toBe(true);
    expect(promoActive(new Date(PROMO.reviewBy + 'T23:00:00-03:00'))).toBe(true);
    expect(promoActive(new Date('2027-01-01T00:00:01-03:00'))).toBe(false);
  });
});
