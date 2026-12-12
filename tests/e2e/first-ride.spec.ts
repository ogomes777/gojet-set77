import { test, expect, type Page } from '@playwright/test';

/** Capítulo "Primeira corrida" (#regras): timeline reversível, fatos estáveis, mídia limpa, sem captura de scroll. */
const unlock = async (page: Page) => {
  await page.goto('/?lang=pt');
  await page.waitForTimeout(800);
  await page.evaluate(() => { const el = document.getElementById('top')!; scrollTo(0, el.getBoundingClientRect().top + scrollY + Math.max(0, el.offsetHeight - innerHeight)); });
  await page.locator('.gj-advance').click();
  await expect(page.locator('html')).toHaveAttribute('data-gj-hero-unlocked', 'true');
};
const at = (page: Page, p: number) => page.evaluate(async (p) => {
  const r = document.querySelector<HTMLElement>('.gj-fr__runway')!;
  scrollTo(0, r.getBoundingClientRect().top + scrollY + p * (r.offsetHeight - innerHeight));
  await new Promise((res) => setTimeout(res, 450));
  const s = document.getElementById('regras')!;
  const cs = getComputedStyle(s);
  return { phase: s.dataset.phase, tone: s.dataset.tone, cover: +cs.getPropertyValue('--fr-cover'), gallery: +cs.getPropertyValue('--fr-gallery'), episode: +cs.getPropertyValue('--fr-episode'), track: getComputedStyle(document.querySelector('.gj-fr__track')!).transform };
}, p);

test.beforeEach(async ({ page }) => { await unlock(page); });

test('primeira corrida: título, seis fatos estáveis (18 e 20 km/h) e links preservados', async ({ page }) => {
  await expect(page.locator('#regras-title')).toHaveText(/Primeira\s+corrida\./);
  const values = await page.locator('.gj-fr__value').allInnerTexts();
  expect(values).toHaveLength(6);
  expect(values[0]).toContain('18 anos');
  expect(values[2]).toContain('20 km/h');
  for (const v of values) { expect(v).not.toMatch(/\b1 anos?\b/); expect(v).not.toMatch(/\b1 km\/h/); expect(v).not.toContain('25 km/h'); }
  // capacete e os cinco guias moram no último painel da galeria, com contexto
  await expect(page.locator('#regras .gj-fr__guides .gj-rules__note')).toContainText('capacete');
  const links = page.locator('#regras .gj-fr__links a');
  await expect(links).toHaveCount(5);
  for (const a of await links.all()) { await expect(a).toHaveAttribute('target', '_blank'); expect((await a.locator('span').innerText()).length).toBeGreaterThan(10); }
  await expect(page.locator('#regras .gj-fr__idx, #regras .gj-fr__pulse')).toHaveCount(0);
});

test('primeira corrida: timeline vai e volta pelo mesmo caminho', async ({ page }) => {
  const pts = [0.08, 0.26, 0.34, 0.6, 0.75, 0.95];
  const down = [];
  for (const p of pts) down.push(await at(page, p));
  expect(down[0]).toMatchObject({ phase: 'title', tone: 'dark' });
  expect(down[0].cover).toBeCloseTo(1);
  expect(down[1]).toMatchObject({ phase: 'figure', tone: 'light' });
  expect(down[2].tone).toBe('light');
  expect(down[3].phase).toBe('gallery');
  expect(down[3].gallery).toBeCloseTo(1);
  expect(down[5].phase).toBe('exit');
  const up = [];
  for (const p of [...pts].reverse()) up.push(await at(page, p));
  up.reverse();
  for (let i = 0; i < pts.length; i++) {
    expect(up[i].phase).toBe(down[i].phase);
    expect(up[i].episode).toBeCloseTo(down[i].episode, 2);
    expect(up[i].track).toBe(down[i].track);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

test('primeira corrida: painel de guias pousa no centro e seus links ficam clicáveis', async ({ page }) => {
  await at(page, 0.885);
  const guides = page.locator('.gj-fr__guides');
  await expect(guides).toHaveAttribute('data-current', '');
  const a = page.locator('.gj-fr__links a').first();
  await expect(a).toBeInViewport();
  expect(await a.evaluate((el) => { const r = el.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('a') === el; })).toBe(true);
});

test('primeira corrida: mídia própria, sem UI, sem erro; scroll vertical nunca é capturado', async ({ page }) => {
  const failed: string[] = [];
  page.on('requestfailed', (r) => failed.push(r.url()));
  page.on('response', (r) => { if (r.url().includes('/first-ride/') && r.status() >= 400) failed.push(r.url()); });
  await at(page, 0.36);
  const v = page.locator('.gj-fr__video');
  await expect(v).toHaveJSProperty('muted', true);
  await expect(v).not.toHaveAttribute('controls', /.*/);
  expect(await v.evaluate((el: HTMLVideoElement) => new URL(el.currentSrc || el.src).pathname)).toMatch(/^\/first-ride\/first-ride-bust-(2160|1440|1080)\.mp4$/);
  const before = await page.evaluate(() => scrollY);
  await page.mouse.move(300, 400); await page.mouse.wheel(0, 600); await page.waitForTimeout(400);
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(before + 100);
  expect(failed).toEqual([]);
});

test('primeira corrida: modo reduzido mostra tudo sem pin', async ({ page }) => {
  await page.evaluate(() => { document.documentElement.dataset.motion = 'reduced'; });
  await page.locator('#regras').scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  expect(await page.locator('.gj-fr__stage').evaluate((el) => getComputedStyle(el).position)).toBe('relative');
  for (const el of await page.locator('.gj-fr__ep').all()) await expect(el).toHaveCSS('opacity', '1');
});

test('crystal entrance is reversible and dissolves before the gallery', async ({page}) => {
  const exposure = async (p:number) => { await at(page,p); return page.locator('#regras').evaluate(el=>{const s=getComputedStyle(el);return {blue:+s.getPropertyValue('--fr-entry-blue'),clear:+s.getPropertyValue('--fr-clear')};}); };
  const entry=await exposure(.21); const calm=await exposure(.38);
  expect(entry.blue).toBeGreaterThan(.85);expect(calm.blue).toBeCloseTo(0);expect(calm.clear).toBeCloseTo(1);
  const back=await exposure(.21);expect(back.blue).toBeCloseTo(entry.blue,1);
  await expect(page.locator('[data-ep=idade] [data-part=plate]')).toHaveAttribute('data-src',/crystal\.svg$/);
  await expect(page.locator('[data-ep=velocidade] [data-part=panel]')).toHaveAttribute('data-src',/crystal\.svg$/);
});
