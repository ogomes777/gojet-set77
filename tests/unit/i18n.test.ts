import { describe, expect, it } from 'vitest';
import pt from '@/i18n/messages/pt';
import en from '@/i18n/messages/en'; import es from '@/i18n/messages/es'; import it_ from '@/i18n/messages/it';
import fr from '@/i18n/messages/fr'; import de from '@/i18n/messages/de'; import ja from '@/i18n/messages/ja';
import zh from '@/i18n/messages/zh'; import ko from '@/i18n/messages/ko';
import { LANGS } from '@/i18n';

const CATALOGS = { en, es, it: it_, fr, de, ja, zh, ko };
const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');
function walk(a: unknown, b: unknown, path: string, errs: string[]) {
  if (typeof a === 'string') { if (typeof b !== 'string' || !b.trim()) errs.push('missing ' + path); else if (ph(a) !== ph(b)) errs.push('placeholders ' + path); return; }
  if (Array.isArray(a)) { if (!Array.isArray(b) || a.length !== b.length) { errs.push('array ' + path); return; } a.forEach((x, i) => walk(x, b[i], `${path}[${i}]`, errs)); return; }
  for (const k of Object.keys(a as object)) walk((a as Record<string, unknown>)[k], (b as Record<string, unknown> | undefined)?.[k], `${path}.${k}`, errs);
}

describe('i18n — 9 idiomas completos', () => {
  it('oferece PT, EN, ES, IT, FR, DE, JA, ZH, KO', () => { expect(LANGS.map((l) => l.code)).toEqual(['pt', 'en', 'es', 'it', 'fr', 'de', 'ja', 'zh', 'ko']); });
  for (const [code, cat] of Object.entries(CATALOGS)) {
    it(`${code}: todas as chaves, placeholders preservados, sem cópia do pt`, () => {
      const errs: string[] = []; walk(pt, cat, code, errs);
      expect(errs).toEqual([]);
      expect(cat).not.toBe(pt);
      expect(cat.hero.c1a).not.toBe(pt.hero.c1a);
      expect(cat.help.faq[0].q).not.toBe(pt.help.faq[0].q);
    });
  }
});
