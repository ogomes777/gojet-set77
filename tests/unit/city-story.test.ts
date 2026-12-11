import {describe,it,expect} from 'vitest';
import {cityReveal,cityHeroProgress,cityTailReveal} from '../../src/components/CityScroll';
import {GUIDES,guideHref} from '../../src/content/guides';
import {APP} from '../../src/content/jet';
describe('city scroll story',()=>{
 it('scrubs forward and backwards instead of latching the first reveal',()=>{
  const h=900;expect(cityReveal(920,h)).toBe(0);expect(cityReveal(500,h)).toBe(1);
  expect(cityReveal(750,h)).toBeGreaterThan(0);expect(cityReveal(750,h)).toBeLessThan(1);
  expect(cityReveal(920,h)).toBe(0);expect(cityHeroProgress(0,h)).toBe(0);expect(cityHeroProgress(900,h)).toBe(1);expect(cityHeroProgress(0,h)).toBe(0);
 });
 it('finishes the final visible chapter at the scroll boundary',()=>{expect(cityTailReveal(5000,5000,900)).toBe(1);expect(cityTailReveal(4000,5000,900)).toBe(0);expect(cityTailReveal(0,0,900)).toBe(1);});
 it('keeps links and operational chapters local with identified official sources',()=>{
  expect(new Set(GUIDES.map(g=>g.slug)).size).toBe(GUIDES.length);
  for(const topic of ['cidades','app','como-funciona','precos','onde-estacionar','seguro','regras-patinete-eletrico','go-jet-plus','ajuda','termos-de-uso','politica-de-privacidade'])expect(GUIDES.some(g=>g.slug===topic&&g.sections.length>0)).toBe(true);
  GUIDES.forEach(g=>expect(g.source).toBe(`https://jetshr.com.br/${g.slug}/`));
  expect(guideHref('https://jetshr.com.br/seguro/')).toBe('#guia/seguro');expect(guideHref(APP.ios)).toBe(APP.ios);
  expect(APP.android).toContain('play.google.com/store/apps/details?id=com.gojet.app');expect(APP.ios).toContain('apps.apple.com/br/app/id6747077366');
 });
});
