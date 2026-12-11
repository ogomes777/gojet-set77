import {describe,it,expect,vi} from 'vitest';
import {ARCS,arcExtent,cityVec,paintGlobe,BRAZIL_VIEW} from '@/components/continuum/globe';
import {CITIES,ORIGIN} from '@/content/cities';
describe('rede completa do globo',()=>{
 it('alcança todos os 53 municípios a partir de Itajaí, sem arestas duplicadas',()=>{
  expect(ARCS).toHaveLength(CITIES.length-1);
  const seen=new Set([ORIGIN.slug]);
  for(let pass=0;pass<CITIES.length;pass++)for(const a of ARCS){if(seen.has(a.from.slug))seen.add(a.city.slug);if(seen.has(a.city.slug))seen.add(a.from.slug);}
  expect([...seen].sort()).toEqual(CITIES.map(c=>c.slug).sort());
  expect(new Set(ARCS.map(a=>[a.from.slug,a.city.slug].sort().join('/'))).size).toBe(52);
 });
 it('conclui todos os traços no fim do capítulo, inclusive os últimos municípios',()=>{
  ARCS.forEach((_,i)=>expect(arcExtent(1,i)).toBe(96));
  ARCS.forEach((_,i)=>expect(arcExtent(0,i)).toBe(0));
 });
 it('desenha todos os pontos e todos os fios no enquadramento inicial do Brasil',()=>{
  vi.stubGlobal('document',{body:{}});vi.stubGlobal('getComputedStyle',()=>({fontFamily:'system-ui'}));vi.stubGlobal('devicePixelRatio',1);
  const gradient={addColorStop:()=>{}};
  const ctx=new Proxy({}, {get:(_target,key)=>key==='measureText'?((text:string)=>({width:text.length*6})):String(key).startsWith('create')?(()=>gradient):(()=>{})});
  const canvas={clientWidth:900,clientHeight:800,width:0,height:0,dataset:{} as Record<string,string>,getContext:()=>ctx};
  try{
   const points=paintGlobe(canvas as unknown as HTMLCanvasElement,{progress:1,...BRAZIL_VIEW,zoom:1,selected:-1,hover:-1,filter:null,glow:0,ambient:0,dark:true});
   expect(points).toHaveLength(53);expect(canvas.dataset.drawnArcs).toBe('52');expect(canvas.dataset.networkCities).toBe('53');
  }finally{vi.unstubAllGlobals();}
 });
 it('liga os pontos reais com altitude sem alterar a posição das cidades',()=>{
  for(const a of ARCS){
   expect(a.pts[0]).toEqual(cityVec[CITIES.indexOf(a.from)]);
   a.pts.at(-1)!.forEach((n,i)=>expect(n).toBeCloseTo(cityVec[CITIES.indexOf(a.city)][i],10));
   expect(Math.hypot(...a.pts[48])).toBeGreaterThan(1.1);
  }
 });
});
