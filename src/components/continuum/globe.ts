import dots from '@/content/globe-dots.json';
import outline from '@/content/brazil-outline.json';
import { CITIES, ORIGIN, UF_HUB, type City } from '@/content/cities';

/** Globo Canvas 2D (portado do SimFlyJourney: projeção, iluminação direcional, arcos slerp com altitude e luz guiada pelo scroll). */
export type Vec = [number, number, number];
const RAD = Math.PI / 180;
export const world = (lat: number, lon: number): Vec => { const a = lat * RAD, b = lon * RAD; return [Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)]; };
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ramp = (x: number, a: number, b: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const brazilRings=outline as [number,number][][];
// Classify land once using the actual national outline, never its bounding box.
const inBrazil=(lat:number,lon:number)=>{
 if(lat< -34.5||lat>5.5||lon< -74.5||lon> -34.5)return false;
 return brazilRings.some(ring=>{let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [a,b]=ring[i],[u,v]=ring[j];if((a>lat)!==(u>lat)&&lon<(v-b)*(lat-a)/(u-a)+b)inside=!inside;}return inside;});
};
const land = (dots as [number, number][]).map(([a, b]) => ({ v: world(a, b), br: inBrazil(a,b) }));
const brazil = brazilRings.map((ring) => ring.map(([a, b]) => world(a, b)));
export const cityVec = CITIES.map((c) => world(c.lat, c.lon));
function arc(a: Vec,b: Vec,t:number,lift:number):Vec {
  const ang=Math.acos(Math.max(-1,Math.min(1,a[0]*b[0]+a[1]*b[1]+a[2]*b[2]))),den=Math.sin(ang)||1;
  const l=Math.sin((1-t)*ang)/den,r=Math.sin(t*ang)/den,alt=1+lift*Math.sin(Math.PI*t);
  return [(a[0]*l+b[0]*r)*alt,(a[1]*l+b[1]*r)*alt,(a[2]*l+b[2]*r)*alt];
}
const hubs=Object.values(UF_HUB);
const hubIndices=new Set(hubs.map(c=>CITIES.indexOf(c)));
/** Rede conectada: 13 ligações entre estados + 39 locais = 52 arestas / 53 cidades.
 * Cada município participa; não há malha completa de 1.378 fios sobrepostos. */
const networkHubs = {...UF_HUB, [ORIGIN.uf]: ORIGIN};
export const ARCS = CITIES.filter(c => c !== ORIGIN).map((city, index) => {
  const hub = networkHubs[city.uf];
  const from = city === hub ? ORIGIN : hub;
  const trunk = from === ORIGIN && city.uf !== ORIGIN.uf;
  const start = world(from.lat, from.lon), end = world(city.lat, city.lon);
  const angle = Math.acos(Math.max(-1, Math.min(1, start.reduce((sum, x, i) => sum + x * end[i], 0))));
  // Taller orbital connections: state trunks rise above local branches.
  // A distance-dependent lift also separates nearby coastal cities in depth.
  const lift = trunk ? Math.min(.68, .36 + angle * .65) : Math.min(.46,.24 + angle * .30 + (index % 5) * .032);
  return {from, city, hero: trunk, lift, pts: Array.from({length: 97}, (_, i) => arc(start, end, i / 96, lift))};
});
/** Todos os arcos terminam a revelação, independentemente do tamanho do catálogo. */
const arcWindows = ARCS.map((a,index)=>{
  const order=index/Math.max(1,ARCS.length-1);
  const start=a.hero ? .055+order*.15:.24+order*.23;
  return {start,end:Math.min(.90,start+(a.hero ? .43:.40))};
});
export const arcExtent = (progress: number, index: number) => {
  const w=arcWindows[index];
  return w?ramp(progress,w.start,w.end)*96:0;
};
const incoming=new Map(ARCS.map((a,i)=>[a.city,i]));
const grids: Vec[][] = [];
for (let la = -60; la <= 60; la += 30) grids.push(Array.from({ length: 121 }, (_, i) => world(la, i * 3 - 180)));
for (let lo = -180; lo < 180; lo += 30) grids.push(Array.from({ length: 61 }, (_, i) => world(i * 3 - 90, lo)));

/** Ângulos que colocam (lat, lon) no centro do disco. */
export const facing = (lat: number, lon: number) => ({ angle: -lon * RAD, tilt: lat * RAD });
export const BRAZIL_VIEW = facing(-14,-51);

export interface GlobeState {
  progress: number; // 0..1 do capítulo do globo (arcos, rótulos)
  angle: number; tilt: number; zoom: number;
  selected: number; hover: number; filter: Set<number> | null;
  glow: number; ambient: number; dark: boolean;
}
export interface Projected { x: number; y: number; z: number; i: number }

let FONT = '';
export function paintGlobe(c: HTMLCanvasElement, s: GlobeState): Projected[] {
  const ctx = c.getContext('2d'); if (!ctx) return [];
  if (!FONT) FONT = getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif';
  const w = c.clientWidth, h = c.clientHeight; if (w < 1 || h < 1) return [];
  const dpr = Math.min(devicePixelRatio || 1, 1.75);
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
  const cs = Math.cos(s.angle), sn = Math.sin(s.angle), ct = Math.cos(s.tilt), st = Math.sin(s.tilt);
  const R = Math.min(w, h) * Math.min(.46,.39 + (s.zoom-1)*.06), cx = w * 0.5, cy = h * 0.51;
  const project = (v: Vec) => { const x = v[0] * cs + v[2] * sn, z = -v[0] * sn + v[2] * cs, y = v[1] * ct - z * st, depth = v[1] * st + z * ct; const radial = Math.hypot(x,y); const zoom = 1 + (s.zoom-1)*.65;
    const r = radial <= 1 ? Math.tanh(radial*zoom)/Math.tanh(zoom) : radial;
    const f = radial > 1e-7 ? r/radial : 1;
    return { x: cx + x*f*R, y: cy - y*f*R, z: depth, rho: r*r }; };
  const disk = (r: number) => { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); };
  const fade = 1 - s.glow;
  // atmosfera sempre dentro do canvas
  const HR = Math.max(R, Math.min(R * 1.4, Math.min(w - cx, cx, h - cy, cy) - 1));
  let g = ctx.createRadialGradient(cx, cy, R * 0.97, cx, cy, HR);
  g.addColorStop(0, `rgba(140,205,255,${0.42 * fade})`); g.addColorStop(0.22, `rgba(92,170,255,${0.2 * fade})`); g.addColorStop(0.6, `rgba(60,140,240,${0.05 * fade})`); g.addColorStop(1, 'rgba(24,118,223,0)');
  ctx.fillStyle = g; disk(HR); ctx.fill();
  g = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.46, R * 0.02, cx + R * 0.16, cy + R * 0.13, R * 1.23);
  g.addColorStop(0, '#386f9e'); g.addColorStop(0.33, '#1b426b'); g.addColorStop(0.68, '#102b48'); g.addColorStop(1, '#061322');
  ctx.fillStyle = g; disk(R); ctx.fill();
  ctx.save(); disk(R); ctx.clip();
  const trace = (vs: Vec[], color: string, width: number, close = false) => {
    ctx.beginPath(); let pen = false;
    for (const v of vs) { const q = project(v); if (q.z < 0) { pen = false; continue; } if (!pen) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y); pen = true; }
    if (close && pen) { const q = project(vs[0]); if (q.z >= 0) ctx.lineTo(q.x, q.y); }
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  };
  for (const vs of grids) trace(vs, '#a2d1ff17', 0.55);
  // terra em 5 faixas de luz (um path por faixa: barato)
  const bins: { x: number; y: number; s: number }[][] = Array.from({ length: 10 }, () => []);
  const dotScale = Math.min(1.8, 0.86 + (s.zoom - 1) * 0.35);
  for (let j = 0; j < land.length; j++) {
    const q = project(land[j].v); if (q.z <= 0.015) continue;
    if (q.x < -4 || q.x > w + 4 || q.y < -4 || q.y > h + 4) continue;
    const shimmer = j % 9 === 0 ? 0.12 * Math.sin(s.ambient * 0.85 + j * 0.73) : 0;
    const light = clamp(0.45 + q.z * 0.52 - ((q.x - cx) / R) * 0.13 - ((q.y - cy) / R) * 0.1 + shimmer);
    const item = { x: q.x, y: q.y, s: (0.65 + q.z * 1.05) * dotScale };
    const br=land[j].br;if(br)item.s*=1.12;
    bins[(br?5:0)+Math.min(4, Math.floor(light * 5))].push(item);
  }
  bins.forEach((bin, i) => { ctx.beginPath(); for (const q of bin) { ctx.moveTo(q.x + q.s, q.y); ctx.arc(q.x, q.y, q.s, 0, Math.PI * 2); } ctx.fillStyle = i<5?`rgba(153,201,245,${0.28 + i * 0.105})`:`rgba(122,203,255,${0.65+(i-5)*.08})`; ctx.fill(); });
  // Two batched strokes create a halo without per-dot shadow blur.
  for (const ring of brazil) {
    trace(ring, `rgba(58,151,255,${.23+.12*ramp(s.zoom,1,2.2)})`, 4.2, true);
    trace(ring, `rgba(197,234,255,${.70+.22*ramp(s.zoom,1,2.2)})`, 1.5, true);
  }
  const shade = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.36, R * 0.12, cx + R * 0.1, cy + R * 0.15, R * 1.16);
  shade.addColorStop(0, '#07132200'); shade.addColorStop(0.65, '#07132200'); shade.addColorStop(1, '#0713228c');
  ctx.fillStyle = shade; disk(R); ctx.fill(); ctx.restore();
  { ctx.save(); disk(R); ctx.clip(); const rim = ctx.createRadialGradient(cx-R*.12,cy-R*.1,R*.62,cx,cy,R*1.01); rim.addColorStop(0,'rgba(150,210,255,0)'); rim.addColorStop(.82,'rgba(150,210,255,.06)'); rim.addColorStop(1,`rgba(190,230,255,${.5*fade})`); ctx.fillStyle=rim; disk(R); ctx.fill(); ctx.restore(); }
  ctx.strokeStyle = `rgba(200,232,255,${0.62 * (0.35 + 0.65 * fade)})`; ctx.lineWidth = 1.2; disk(R); ctx.stroke();

  // arcos ilustrativos + luz que percorre o traço pela POSIÇÃO do scroll (reverter o scroll reverte a luz)
  
  const visible = (q: ReturnType<typeof project>) => (q.z >= 0 || q.rho > 1.005);
  const N = 96;
  ctx.save(); // Sem recorte circular: altitude dos arcos precisa ficar fora da esfera.
  let drawnArcs = 0;
  ARCS.forEach((a, k) => {
    const extent = arcExtent(s.progress, k); if (extent < 0.001) return;
    drawnArcs++;
    const n = Math.floor(extent), pts = a.pts.slice(0, n + 1).map(project);
    if (n < N && extent > n) { const A = a.pts[n], B = a.pts[n + 1], f = extent - n; pts.push(project([mix(A[0], B[0], f), mix(A[1], B[1], f), mix(A[2], B[2], f)])); }
    const path = () => { ctx.beginPath(); let pen = false; for (const q of pts) { if (!visible(q)) { pen = false; continue; } if (!pen) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y); pen = true; } };
    const selected=s.selected>=0&&(CITIES[s.selected]===a.city||CITIES[s.selected]===a.from);
    const active=selected||a.hero;
    const filtered=!!s.filter&&!s.filter.has(CITIES.indexOf(a.city))&&!s.filter.has(CITIES.indexOf(a.from));
    const strength=filtered ? .20:selected ? .94:a.hero ? .83:.65;
    const width=selected?2.15:a.hero?1.75:1.1;
    ctx.save();ctx.lineJoin='round';ctx.lineCap='round';ctx.globalAlpha=strength;
    // A wide atmospheric skirt, a saturated optical sheath and a fine
    // luminous core. Reuse the same canvas path rather than blur each segment.
    path();ctx.strokeStyle=active?'#398dff20':'#338dff17';ctx.lineWidth=active?8:5;ctx.stroke();
    ctx.strokeStyle=active?'#429fff7d':'#439bec50';ctx.lineWidth=width+1.9;ctx.stroke();
    ctx.strokeStyle=active?'#d5f4ff':'#a6daff';ctx.lineWidth=width;ctx.stroke();
    // A short signal follows the actual revealed tip. Its position depends
    // exclusively on scroll progress, including while scrubbing backward.
    if(!filtered){
      const win=arcWindows[k],travel=ramp(s.progress,win.start,win.end);
      const pulseAlpha=(1-ramp(s.progress,win.end,Math.min(1,win.end+.13)))*ramp(travel,0,.075);
      if(pulseAlpha>.005){
        const tail=Math.max(0,pts.length-(active?17:12));
        const signal=(from:number,to:number)=>{ctx.beginPath();let pen=false;for(let j=from;j<to;j++){const q=pts[j];if(!visible(q)){pen=false;continue;}if(pen)ctx.lineTo(q.x,q.y);else ctx.moveTo(q.x,q.y);pen=true;}};
        ctx.globalAlpha=strength*pulseAlpha*.42;signal(tail,pts.length);ctx.strokeStyle='#40b8ff';ctx.lineWidth=width+3.5;ctx.stroke();
        ctx.globalAlpha=strength*pulseAlpha;signal(Math.max(tail,pts.length-7),pts.length);ctx.strokeStyle='#effcff';ctx.lineWidth=width+.7;ctx.stroke();
        const tip=pts[pts.length-1];if(tip&&visible(tip)){
          ctx.globalAlpha=pulseAlpha*strength*.26;ctx.fillStyle='#48aaff';ctx.beginPath();ctx.arc(tip.x,tip.y,active?7:5,0,Math.PI*2);ctx.fill();
          ctx.globalAlpha=pulseAlpha*strength;ctx.fillStyle='#f5fcff';ctx.beginPath();ctx.arc(tip.x,tip.y,active?3:2,0,Math.PI*2);ctx.fill();
        }
      }
    }
    ctx.restore();
  });

  ctx.restore();
  // cidades: todas verificadas; rótulos sem sobreposição (gulosos, prioridade selecionada > hover > capitais)
  const cityAlpha = ramp(s.progress, 0.02, 0.2);
  const out: Projected[] = [];
  cityVec.forEach((v, i) => { const q = project(v); if (q.z < 0.03) return; out.push({ x: q.x, y: q.y, z: q.z, i }); });
  const dim = (i: number) => s.filter && !s.filter.has(i);
  ctx.globalAlpha = cityAlpha;
  for (const q of out) {
    const sel = q.i === s.selected, hov = q.i === s.hover, faded = dim(q.i);
    const hub=hubIndices.has(q.i); const r = sel ? 4.8 : hov ? 4 : hub?3:2.25;
    if (!faded) { const halo = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, sel ? 18 : 8); halo.addColorStop(0, sel ? '#9fd2ffd0' : '#8bcaff80'); halo.addColorStop(1, '#8bcaff00'); ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(q.x, q.y, sel ? 18 : 8, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = faded ? '#6f8fb0' : sel ? '#ffffff' : '#e4f5ff'; ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, Math.PI * 2); ctx.fill();
    if(hub&&!sel){ctx.strokeStyle='#a8d8ffb0';ctx.lineWidth=.8;ctx.beginPath();ctx.arc(q.x,q.y,5,0,Math.PI*2);ctx.stroke();}
    const edge=incoming.get(CITIES[q.i]);
    if(edge!==undefined&&!faded){
      const arrival=arcWindows[edge].end;
      const burst=ramp(s.progress,arrival-.035,arrival+.09);
      const power=ramp(s.progress,arrival-.035,arrival)*(1-ramp(s.progress,arrival+.015,arrival+.09));
      if(power>.005){ctx.save();ctx.globalAlpha=cityAlpha*power*.78;ctx.strokeStyle='#a2e2ff';ctx.lineWidth=1;ctx.beginPath();ctx.arc(q.x,q.y,r+3+burst*10,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#e7f9ff';ctx.beginPath();ctx.arc(q.x,q.y,r+power*1.2,0,Math.PI*2);ctx.fill();ctx.restore();}
    }
    if (sel) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(q.x, q.y, 9, 0, Math.PI * 2); ctx.stroke(); }
  }
  c.dataset.cityMarkers=String(out.length); c.dataset.networkCities=String(CITIES.length); c.dataset.networkArcs=String(ARCS.length); c.dataset.drawnArcs=String(drawnArcs); c.dataset.stateMarkers=String(out.filter(q=>hubIndices.has(q.i)).length);
  const order = [...out].sort((a, b) => score(b, s) - score(a, s));
  const boxes: [number, number, number, number][] = [];
  ctx.textBaseline = 'middle';
  for (const q of order) {
    const city = CITIES[q.i], sel = q.i === s.selected, hov = q.i === s.hover;
    const showAll = s.zoom >= 1.9;
    if (!sel && !hov && !(showAll || (city.capital && s.zoom >= 1.25) || city === ORIGIN || (s.progress > .48 && hubIndices.has(q.i)))) continue;
    if (dim(q.i) && !sel) continue;
    ctx.font = `${sel ? 650 : 500} ${sel ? 13 : 11}px ${FONT}`;
    const label = sel || hov || showAll ? `${city.name} · ${city.uf}` : hubIndices.has(q.i) ? city.uf : city.name;
    const tw = ctx.measureText(label).width, bx = q.x + 9, by = q.y - 8;
    const box: [number, number, number, number] = [bx - 2, by - 8, bx + tw + 2, by + 8];
    if (!sel && boxes.some((b) => !(box[2] < b[0] || box[0] > b[2] || box[3] < b[1] || box[1] > b[3]))) continue;
    if (box[2] > w - 2 || box[1] < 2) continue;
    boxes.push(box);
    ctx.fillStyle = sel ? '#ffffff' : '#d9ebfb'; ctx.shadowColor = '#05122190'; ctx.shadowBlur = 6; ctx.fillText(label, bx, by); ctx.shadowBlur = 0;
  }
  ctx.globalAlpha = 1;
  return out;
}
const score = (q: Projected, s: GlobeState) => (q.i === s.selected ? 1e4 : 0) + (q.i === s.hover ? 5e3 : 0) + (hubIndices.has(q.i) ? 300 : 0) + (CITIES[q.i].capital ? 100 : 0) + (CITIES[q.i] === ORIGIN ? 200 : 0) + q.z;

export function pick(points: Projected[], x: number, y: number, radius = 16) {
  let best = -1, bd = radius;
  for (const q of points) { const d = Math.hypot(q.x - x, q.y - y); if (d < bd) { bd = d; best = q.i; } }
  return best;
}
export type { City };
