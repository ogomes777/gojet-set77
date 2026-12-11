// Pontos de terra do globo a partir do Natural Earth (domínio público) via world-atlas (ISC).
// Global 110m (passo 1,55°) + América do Sul 50m (passo 0,55°) para o zoom nas cidades brasileiras.
// Contorno do Brasil (countries-50m, id 076) simplificado. Executado em build-time, nunca em runtime.
import { readFileSync, writeFileSync } from 'node:fs';
import { feature } from 'topojson-client';
import { geoContains } from 'd3-geo';
const load = (f) => JSON.parse(readFileSync(new URL(`../node_modules/world-atlas/${f}`, import.meta.url)));
const land110 = feature(load('land-110m.json'), load('land-110m.json').objects.land);
const t50 = load('land-50m.json'); const land50 = feature(t50, t50.objects.land);
const dots = [];
const grid = (lat0, lat1, lon0, lon1, step, shape) => {
  for (let lat = lat0; lat <= lat1; lat += step) {
    const n = Math.max(1, Math.round((360 * Math.cos((lat * Math.PI) / 180)) / step));
    for (let i = 0; i < n; i++) {
      const lon = -180 + (i + (Math.abs(Math.round(lat / step)) % 2) * 0.5) * (360 / n);
      if (lon < lon0 || lon > lon1) continue;
      if (geoContains(shape, [lon, lat])) dots.push([Math.round(lat * 10) / 10, Math.round(lon * 10) / 10]);
    }
  }
};
const SA = { lat0: -56, lat1: 13, lon0: -82, lon1: -34 };
grid(-58, 82, -180, 180, 1.55, land110);
const before = dots.length;
for (let k = dots.length - 1; k >= 0; k--) { const [la, lo] = dots[k]; if (la >= SA.lat0 && la <= SA.lat1 && lo >= SA.lon0 && lo <= SA.lon1) dots.splice(k, 1); }
grid(SA.lat0, SA.lat1, SA.lon0, SA.lon1, 0.55, land50);
writeFileSync(new URL('../src/content/globe-dots.json', import.meta.url), JSON.stringify(dots));
const c50 = load('countries-50m.json');
const br = feature(c50, c50.objects.countries).features.find((f) => f.id === '076');
const rings = (br.geometry.type === 'Polygon' ? [br.geometry.coordinates] : br.geometry.coordinates).map((poly) => poly[0]);
const simplify = (ring, d) => { const out = [ring[0]]; for (const p of ring) { const q = out[out.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= d) out.push(p); } return out; };
const outline = rings.filter((r) => r.length > 40).map((r) => simplify(r, 0.18).map(([lo, la]) => [Math.round(la * 100) / 100, Math.round(lo * 100) / 100]));
writeFileSync(new URL('../src/content/brazil-outline.json', import.meta.url), JSON.stringify(outline));
console.log('globe dots:', dots.length, '(global', before, ') brazil rings:', outline.length, outline.map((r) => r.length));
