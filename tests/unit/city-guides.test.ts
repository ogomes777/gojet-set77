import {describe,it,expect}from'vitest';
import {existsSync,readFileSync}from'node:fs';
import {createHash}from'node:crypto';
import {CITIES}from'@/content/cities';
import {CITY_GUIDES}from'@/content/city-guides';
describe('guias e acervo por município',()=>{
 it('tem um guia individual com fonte oficial para cada ponto do globo',()=>{
  expect(Object.keys(CITY_GUIDES).sort()).toEqual(CITIES.map(c=>c.slug).sort());
  for(const c of CITIES){const g=CITY_GUIDES[c.slug];expect(g.source).toBe(`https://jetshr.com.br/cidades/${c.slug}/`);expect(g.summary.length).toBeGreaterThan(60);}
 });
 it('mantém mídia local válida, rastreável e separada por cidade',()=>{
  for(const c of CITIES)for(const m of CITY_GUIDES[c.slug].media){
   expect(m.src.startsWith(`/cities/${c.slug}/`)).toBe(true);
   expect(m.originalUrl).toMatch(/^https:\/\//);expect(m.source).toMatch(/^https:\/\//);
   const p=`public${m.src}`;expect(existsSync(p),p).toBe(true);
   expect(createHash('sha256').update(readFileSync(p)).digest('hex')).toBe(m.sha256);
   expect(m.width).toBeGreaterThan(100);expect(m.height).toBeGreaterThan(100);
  }
 });
 it('não atribui vídeos de outra cidade aos guias sem vídeo local',()=>{
  const videoCities=Object.entries(CITY_GUIDES).filter(([,g])=>g.media.some(m=>m.kind==='video')).map(([slug])=>slug).sort();
  expect(videoCities).toEqual(['aracaju','balneario-camboriu','blumenau','curitiba','maceio','sao-jose-dos-campos','sao-paulo','vila-velha']);
 });
});
