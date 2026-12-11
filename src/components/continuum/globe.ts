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

const land = (dots as [number, number][]).map(([a, b]) => ({ v: world(a, b), br: a > -34.5 && a < 5.5 && b > -74.5 && b < -34.5 }));
const brazil = (outline as [number, number][][]).map((ring) => ring.map(([a, b]) => world(a, b)));
export const cityVec = CITIES.map((c) => world(c.lat, c.lon));
function arc(a: Vec, b: Vec, t: number, bend: number, skew: number, lift = 0.23): Vec {
  const ang = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))), den = Math.sin(ang) || 1;
  const l = Math.sin((1 - t) * ang) / den, r = Math.sin(t * ang) / den, alt = 1 + lift * Math.sin(Math.PI * t);
  // Same spherical interpolation and altitude as SimFly. Domestic endpoints are
  // close together: art-directed offshore curvature gives the illustrative
  // connections room to breathe without moving any actual city coordinates.
  const x = a[0]*l+b[0]*r, y = a[1]*l+b[1]*r, z = a[2]*l+b[2]*r;
  const h = Math.hypot(x,z) || 1, east: Vec = [z/h,0,-x/h];
  const north: Vec = [-x*y/h,h,-z*y/h];
  const bow = bend*Math.sin(Math.PI*t), spread = skew*Math.sin(2*Math.PI*t)*Math.sin(Math.PI*t);
  const v: Vec = [x+east[0]*bow+north[0]*spread,y+north[1]*spread,z+east[2]*bow+north[2]*spread];
  const norm = Math.hypot(...v) || 1;
  return [v[0]*alt/norm,v[1]*alt/norm,v[2]*alt/norm];
}
const origin = world(ORIGIN.lat, ORIGIN.lon);
/** arcos ILUSTRATIVOS: Itajaí (primeira cidade, dez/2023) → cidade-sede de cada UF. Não são rotas de aluguel. */
const HERO_ARCS: Record<string,[number,number]> = { PA:[1.42,.32], RN:[1.08,-.19], BA:[.84,-.36], DF:[.67,.38] };
export const ARCS = Object.values(UF_HUB).filter(c => c !== ORIGIN).sort((a,b) => Number(!!HERO_ARCS[b.uf])-Number(!!HERO_ARCS[a.uf]) || b.lat-a.lat)
  .map((c,k) => {
    const hero=HERO_ARCS[c.uf], [bend,skew]=hero ?? [.15+(k%4)*.075, (k%2 ? -.12 : .12)];
    return { city:c, hero:!!hero, pts:Array.from({length:97},(_,i)=>arc(origin,world(c.lat,c.lon),i/96,bend,skew)) };
  });
const grids: Vec[][] = [];
for (let la = -60; la <= 60; la += 30) grids.push(Array.from({ length: 121 }, (_, i) => world(la, i * 3 - 180)));
for (let lo = -180; lo < 180; lo += 30) grids.push(Array.from({ length: 61 }, (_, i) => world(i * 3 - 90, lo)));

/** Ângulos que colocam (lat, lon) no centro do disco. */
export const facing = (lat: number, lon: number) => ({ angle: -lon * RAD, tilt: lat * RAD });
export const BRAZIL_VIEW = { angle: 0.25, tilt: 0.08 };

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
  const bins: { x: number; y: number; s: number }[][] = Array.from({ length: 5 }, () => []);
  const dotScale = Math.min(1.8, 0.86 + (s.zoom - 1) * 0.35);
  for (let j = 0; j < land.length; j++) {
    const q = project(land[j].v); if (q.z <= 0.015) continue;
    if (q.x < -4 || q.x > w + 4 || q.y < -4 || q.y > h + 4) continue;
    const shimmer = j % 9 === 0 ? 0.12 * Math.sin(s.ambient * 0.85 + j * 0.73) : 0;
    const light = clamp(0.45 + q.z * 0.52 - ((q.x - cx) / R) * 0.13 - ((q.y - cy) / R) * 0.1 + shimmer);
    const item = { x: q.x, y: q.y, s: (0.65 + q.z * 1.05) * dotScale };
    bins[Math.min(4, Math.floor(light * 5))].push(item);
  }
  bins.forEach((bin, i) => { ctx.beginPath(); for (const q of bin) { ctx.moveTo(q.x + q.s, q.y); ctx.arc(q.x, q.y, q.s, 0, Math.PI * 2); } ctx.fillStyle = `rgba(153,201,245,${0.32 + i * 0.12})`; ctx.fill(); });
  for (const ring of brazil) trace(ring, `rgba(190,228,255,${0.12 + 0.36 * ramp(s.zoom, 1, 2.2)})`, 0.9, true);
  const shade = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.36, R * 0.12, cx + R * 0.1, cy + R * 0.15, R * 1.16);
  shade.addColorStop(0, '#07132200'); shade.addColorStop(0.65, '#07132200'); shade.addColorStop(1, '#0713228c');
  ctx.fillStyle = shade; disk(R); ctx.fill(); ctx.restore();
  { ctx.save(); disk(R); ctx.clip(); const rim = ctx.createRadialGradient(cx-R*.12,cy-R*.1,R*.62,cx,cy,R*1.01); rim.addColorStop(0,'rgba(150,210,255,0)'); rim.addColorStop(.82,'rgba(150,210,255,.06)'); rim.addColorStop(1,`rgba(190,230,255,${.5*fade})`); ctx.fillStyle=rim; disk(R); ctx.fill(); ctx.restore(); }
  ctx.strokeStyle = `rgba(200,232,255,${0.62 * (0.35 + 0.65 * fade)})`; ctx.lineWidth = 1.2; disk(R); ctx.stroke();

  // arcos ilustrativos + luz que percorre o traço pela POSIÇÃO do scroll (reverter o scroll reverte a luz)
  const reveal = ramp(s.progress, 0.06, 0.74);
  const visible = (q: ReturnType<typeof project>) => (q.z >= 0 || q.rho > 1.002) && q.rho < 1.13;
  const N = 96;
  ctx.save(); disk(R*1.06); ctx.clip();
  ARCS.forEach((a, k) => {
    const extent = ramp(reveal, k * 0.022, 0.66 + k * 0.022) * N; if (extent < 0.001) return;
    const n = Math.floor(extent), pts = a.pts.slice(0, n + 1).map(project);
    if (n < N && extent > n) { const A = a.pts[n], B = a.pts[n + 1], f = extent - n; pts.push(project([mix(A[0], B[0], f), mix(A[1], B[1], f), mix(A[2], B[2], f)])); }
    const path = () => { ctx.beginPath(); let pen = false; for (const q of pts) { if (!visible(q)) { pen = false; continue; } if (!pen) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y); pen = true; } };
    const active = s.selected >= 0 ? CITIES[s.selected]?.uf === a.city.uf : a.hero;
    const subordinate = s.selected < 0 && !a.hero;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    path(); ctx.strokeStyle = active ? '#3e9dff45' : '#2770b525'; ctx.lineWidth = active ? 6 : 3; ctx.globalAlpha = subordinate ? .42 : 1; ctx.stroke();
    path(); ctx.strokeStyle = active ? '#b6e3ff' : '#5897ce8a'; ctx.lineWidth = active ? 1.9 : 1; ctx.stroke();
    const center = Math.min(extent, N * clamp((s.progress - (0.04 + k * 0.02)) / (0.9 - k * 0.02)));
    ctx.lineCap = 'butt'; ctx.lineWidth = active ? 1.9 : 1;
    for (let j = 1; j < pts.length; j++) {
      const A = pts[j - 1], B = pts[j]; if (!visible(A) || !visible(B)) continue;
      const la = clamp(1 - Math.abs(j - 1 - center) / 15), lb = clamp(1 - Math.abs(j - center) / 15);
      const aa = la * la * (3 - 2 * la) * (active ? .95 : .55), bb = lb * lb * (3 - 2 * lb) * (active ? .95 : .55); if (Math.max(aa, bb) < 0.008 || Math.hypot(B.x-A.x,B.y-A.y)<.001) continue;
      const shine = ctx.createLinearGradient(A.x, A.y, B.x, B.y); shine.addColorStop(0, `rgba(240,251,255,${aa})`); shine.addColorStop(1, `rgba(240,251,255,${bb})`);
      ctx.strokeStyle = shine; ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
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
    const r = sel ? 4.4 : hov ? 3.6 : 2.3 + 0.4 * Math.min(1, s.zoom - 1);
    if (!faded) { const halo = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, sel ? 18 : 8); halo.addColorStop(0, sel ? '#9fd2ffd0' : '#8bcaff80'); halo.addColorStop(1, '#8bcaff00'); ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(q.x, q.y, sel ? 18 : 8, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = faded ? '#6f8fb0' : sel ? '#ffffff' : '#e4f5ff'; ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, Math.PI * 2); ctx.fill();
    if (sel) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(q.x, q.y, 9, 0, Math.PI * 2); ctx.stroke(); }
  }
  const order = [...out].sort((a, b) => score(b, s) - score(a, s));
  const boxes: [number, number, number, number][] = [];
  ctx.textBaseline = 'middle';
  for (const q of order) {
    const city = CITIES[q.i], sel = q.i === s.selected, hov = q.i === s.hover;
    const showAll = s.zoom >= 1.9;
    if (!sel && !hov && !(showAll || (city.capital && s.zoom >= 1.25) || city === ORIGIN || (s.progress > .48 && !!HERO_ARCS[city.uf] && UF_HUB[city.uf] === city))) continue;
    if (dim(q.i) && !sel) continue;
    ctx.font = `${sel ? 650 : 500} ${sel ? 13 : 11}px ${FONT}`;
    const label = sel || hov ? `${city.name} · ${city.uf}` : city.name;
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
const score = (q: Projected, s: GlobeState) => (q.i === s.selected ? 1e4 : 0) + (q.i === s.hover ? 5e3 : 0) + (CITIES[q.i].capital ? 100 : 0) + (CITIES[q.i] === ORIGIN ? 200 : 0) + q.z;

export function pick(points: Projected[], x: number, y: number, radius = 16) {
  let best = -1, bd = radius;
  for (const q of points) { const d = Math.hypot(q.x - x, q.y - y); if (d < bd) { bd = d; best = q.i; } }
  return best;
}
export type { City };
