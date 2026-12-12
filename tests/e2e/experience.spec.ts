import { test, expect, type Page } from '@playwright/test';

const scrollTo = (page: Page, id: string, f: number) => page.evaluate(([id, f]) => {
  const el = document.getElementById(id as string)!; const top = el.getBoundingClientRect().top + scrollY;
  window.scrollTo(0, top + Math.max(0, el.offsetHeight - innerHeight) * (f as number));
}, [id, f] as const);
const settle = (page: Page, ms = 400) => page.waitForTimeout(ms);
const openExperience = async (page: Page) => {
  await scrollTo(page, 'top', 1);
  await page.locator('.gj-advance').click();
  await expect(page.locator('html')).toHaveAttribute('data-gj-hero-unlocked', 'true');
  await page.waitForFunction(() => Math.abs(document.getElementById('portal')!.getBoundingClientRect().top) < 3);
};

test.beforeEach(async ({ page }) => { await page.goto('/?lang=pt'); await settle(page, 800); });

test('hero: filme V8 em autoplay, mudo, loop, inline — e o scroll NUNCA busca o vídeo', async ({ page }) => {
  const v = page.locator('#top video');
  await expect(v).toHaveJSProperty('muted', true);
  await expect(v).toHaveJSProperty('loop', true);
  await expect(v).toHaveJSProperty('playsInline', true);
  const src = await v.evaluate((el: HTMLVideoElement) => el.currentSrc || el.src);
  expect(src).toMatch(/hero-(720|1080|2160)\.mp4$/);
  await page.evaluate(() => { const el = document.querySelector('#top video')!; (window as unknown as { seeks: number }).seeks = 0; el.addEventListener('seeking', () => { (window as unknown as { seeks: number }).seeks++; }); });
  for (const f of [0.1, 0.2, 0.4, 0.15, 0.05, 0.3]) { await scrollTo(page, 'top', f); await settle(page, 150); }
  expect(await page.evaluate(() => (window as unknown as { seeks: number }).seeks)).toBe(0);
  await scrollTo(page, 'top', 0); await settle(page, 1200);
  expect(await v.evaluate((el: HTMLVideoElement) => el.paused)).toBe(false);
});

test('hero: marca e patinete são reversíveis (mesmo estado descendo e subindo)', async ({ page }) => {
  const read = () => page.evaluate(() => { const f = document.querySelector<HTMLElement>('.gj-film')!; return [f.style.getPropertyValue('--title-alpha'), f.style.getPropertyValue('--go-x'), f.style.getPropertyValue('--outline-alpha')]; });
  await scrollTo(page, 'top', 0.30); await settle(page); const down = await read();
  await scrollTo(page, 'top', 0.6); await settle(page);
  await scrollTo(page, 'top', 0.30); await settle(page); const up = await read();
  expect(up).toEqual(down);
  expect(Number(down[0])).toBeGreaterThan(0.5);
});

test('menu: abre como diálogo, fecha com Escape e devolve o foco', async ({ page }) => {
  const burger = page.locator('.sfh__right .sfh__burger');
  await burger.click();
  await expect(page.locator('dialog.sfm')).toHaveJSProperty('open', true);
  await expect(page.locator('.sfm__nav a')).toHaveCount(6);
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog.sfm')).toHaveJSProperty('open', false);
  await expect(burger).toBeFocused();
});

test('menu: navegar para um capítulo fecha o menu e foca o título', async ({ page }) => {
  await page.locator('.sfh__right .sfh__burger').click();
  await page.locator('.sfm__nav a[href="#ajuda"]').click();
  await expect(page.locator('dialog.sfm')).toHaveJSProperty('open', false);
  await expect(page.locator('#ajuda-title')).toBeFocused();
});

test('tema claro/escuro persiste após recarregar', async ({ page }) => {
  await page.locator('.sfh__switch').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.goto('/'); await settle(page);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.locator('.sfh__switch').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('idioma: troca ao vivo para os 9 idiomas e persiste', async ({ page }) => {
  for (const [code, html] of [['ja', 'ja'], ['ko', 'ko'], ['zh', 'zh-Hans'], ['de', 'de'], ['fr', 'fr'], ['it', 'it'], ['es', 'es'], ['en', 'en']]) {
    await page.locator('.sfh__locale').click();
    await page.locator(`#sfh-langs button[lang="${html}"]`).click();
    await expect(page.locator('html')).toHaveAttribute('lang', html);
    const text = await page.locator('#produto-title').innerText();
    expect(text.length).toBeGreaterThan(3);
    expect(text).not.toContain('Feito para');
    void code;
  }
  await page.goto('/'); await settle(page, 1200);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('#produto-title')).toContainText(/street/i);
});

test('globo: busca sem acento, centraliza a cidade e abre a página oficial', async ({ page }) => {
  await openExperience(page);
  await scrollTo(page, 'rotas-preview', 0.55); await settle(page, 900);
  await expect(page.locator('.gj-cont__meta')).toHaveCount(0);
  await expect(page.locator('.gj-cont__routes .gj-kicker')).toHaveCount(0);
  await expect(page.locator('.gj-explore__zoom')).toHaveCount(0);
  await expect(page.locator('.gj-explore__toggle svg')).toBeVisible();
  await page.locator('.gj-explore__toggle').click();
  await page.locator('.gj-explore input[type=search]').fill('sao bern');
  await expect(page.locator('.gj-explore__list button')).toHaveCount(1);
  await page.locator('.gj-explore__list button').first().click();
  const link = page.locator('.gj-explore__card .gj-city-enter');
  await expect(link).toContainText('São Bernardo do Campo');
  await page.locator('.gj-explore select').selectOption('SC');
  await page.locator('.gj-explore input[type=search]').fill('');
  expect(await page.locator('.gj-explore__list button').count()).toBeGreaterThan(3);
});

test('produto: números revertem com o scroll', async ({ page }) => {
  await openExperience(page);
  await scrollTo(page,'produto',.2);await settle(page,1100);await expect(page.locator('.gj-specs dt')).toHaveText(['0','0','0']);
  await scrollTo(page,'produto',.8);await settle(page,1100);await expect(page.locator('.gj-specs dt')).toHaveText(['25','20','100']);
  await scrollTo(page,'produto',.49);await settle(page,1100);await expect(page.locator('.gj-specs dt').last()).toHaveText('50');
  await scrollTo(page,'produto',.2);await settle(page,1100);await expect(page.locator('.gj-specs dt')).toHaveText(['0','0','0']);
});
test('vídeo instrucional: título, filme mudo e passos reversíveis', async ({ page }) => {
  await openExperience(page);
  await scrollTo(page,'como-usar',0);await settle(page);await expect(page.locator('#como-usar')).toHaveAttribute('data-phase','title');
  await scrollTo(page,'como-usar',.42);await settle(page);await expect(page.locator('#como-usar')).toHaveAttribute('data-step','0');
  const v=page.locator('.gj-video video');
  await expect(v).toHaveJSProperty('muted',true);await expect(v).toHaveJSProperty('loop',true);
  await scrollTo(page,'como-usar',.88);await settle(page);await expect(page.locator('#como-usar')).toHaveAttribute('data-step','3');
  await scrollTo(page,'como-usar',.42);await settle(page);await expect(page.locator('#como-usar')).toHaveAttribute('data-step','0');
  await expect(page.locator('.gj-video__controls button')).toHaveCount(1);
  await expect(page.locator('.gj-video__corner button')).toHaveCount(2);
  await expect(page.locator('.gj-video__fullscreen')).toBeVisible();
});

test('cupom: cópia mostra confirmação real (ou falha honesta)', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openExperience(page);
  await page.locator('#cupom').scrollIntoViewIfNeeded();
  await page.locator('#cupom button').click();
  await expect(page.locator('.gj-promo__status')).toHaveAttribute('data-state', 'ok');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('GOJET503S');
});

test('links externos abrem em nova aba com rel seguro; nenhum resíduo de aviação', async ({ page }) => {
  const bad = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLAnchorElement>('a[target=_blank]')).filter((a) => !/noopener/.test(a.rel)).map((a) => a.href));
  expect(bad).toEqual([]);
  const text = (await page.locator('body').innerText()).toLowerCase();
  for (const w of ['aeronave', 'simfly', 'turbina', 'voo ', 'jatinho']) expect(text).not.toContain(w);
});

test('sem rolagem horizontal em nenhum ponto', async ({ page }) => {
  await openExperience(page);
  for (const id of ['top', 'portal', 'rotas-preview', 'produto', 'como-usar', 'regras', 'preco', 'ajuda', 'contato']) {
    await page.locator(`#${id}`).scrollIntoViewIfNeeded().catch(() => {});
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  }
});


test('hero: trava nativa aguarda seta, sem copies nem ponte; filme continua', async ({ page }) => {
  await expect(page.locator('.gj-advance')).toBeHidden();
  await expect(page.locator('.gj-copies')).toHaveCount(0);
  await expect(page.locator('.gj-bridge')).toHaveCount(0);
  await page.evaluate(() => window.scrollTo(0, 1e7));
  const arrow = page.locator('.gj-advance');
  await expect(arrow).toBeVisible();
  await expect(page.locator('.gj-cont')).toBeHidden();
  await expect(page.locator('#top video')).toBeInViewport({ ratio: 0.98 });
  expect(await arrow.evaluate(el => { const r=el.getBoundingClientRect(); const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2); return !!hit && el.contains(hit); })).toBe(true);
  await expect(page.locator('#portal')).toHaveJSProperty('inert', true);
  const cap = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, 5000);
  await settle(page, 500);
  expect(Math.abs((await page.evaluate(() => scrollY)) - cap)).toBeLessThan(3);
  const video = page.locator('#top video');
  await expect(video).toHaveJSProperty('paused', false);
  const t = await video.evaluate((v: HTMLVideoElement) => v.currentTime);
  await settle(page, 700);
  expect(await video.evaluate((v: HTMLVideoElement) => v.currentTime)).not.toBe(t);
  await scrollTo(page, 'top', .3);
  await expect(arrow).toBeHidden();
  await openExperience(page);
  await expect(page.locator('#portal')).toHaveJSProperty('inert', false);
  await expect(page.locator('#portal-title')).toBeFocused();
});

test('header Solar: transparente em repouso, vidro só no hover e PNG alpha', async ({ page }) => {
  await page.mouse.move(5, 300);
  const bar = page.locator('.sfh__bar');
  await expect.poll(() => bar.evaluate(el => getComputedStyle(el, '::before').opacity)).toBe('0');
  await expect(page.locator('.sfh__raster-light')).toHaveAttribute('src', /^data:image\/png;base64,/);
  await bar.hover();
  await expect.poll(() => bar.evaluate(el => getComputedStyle(el, '::before').opacity)).toBe('1');
  await page.mouse.move(5, 300);
  await expect.poll(() => bar.evaluate(el => getComputedStyle(el, '::before').opacity)).toBe('0');
  await expect(page.locator('.sfh__contact-icon')).toHaveAttribute('href', '#contato');
});


test('hero: dica visual recorrente nunca libera a experiência', async ({ page }) => {
  await page.evaluate(() => scrollTo(0, 1e7));
  const arrow = page.locator('.gj-advance'), hint = page.locator('.gj-advance-hint');
  await expect(arrow).toBeVisible();
  await expect(hint).toHaveCount(1);
  await expect(hint).toHaveCSS('pointer-events', 'none');
  await expect(hint).toHaveCount(0, { timeout: 4000 });
  await expect(hint).toHaveCount(1, { timeout: 8500 });
  await expect(page.locator('#portal')).toHaveJSProperty('inert', true);
  await expect(page.locator('#top video')).toHaveJSProperty('paused', false);
  await scrollTo(page, 'top', .3);
  await expect(arrow).toBeHidden();
  await page.evaluate(() => scrollTo(0, 1e7));
  await expect(arrow).toBeVisible();
  await expect(hint).toHaveCount(1);
  await openExperience(page);
  await expect(hint).toHaveCount(0);
});

 test('portal interno da cidade abre sem sair da GOJET', async ({page})=>{await openExperience(page);await page.evaluate(()=>window.dispatchEvent(new CustomEvent('gojet:city',{detail:'anchieta'})));await expect(page.locator('.gj-city-portal:not(.gj-topic-portal)')).toBeVisible();await expect(page.locator('.gj-city-portal:not(.gj-topic-portal) h1')).toContainText('Anchieta');await expect(page).toHaveURL(/#cidade\/anchieta$/);await page.locator('.gj-city-portal:not(.gj-topic-portal) header button').first().click();await expect(page.locator('.gj-city-portal:not(.gj-topic-portal)')).not.toBeVisible();});

 test('V10: apresentação central e inspeção sem tooltip pré-aberto', async ({page})=>{await openExperience(page);await scrollTo(page,'produto',.62);await settle(page,1100);await expect(page.locator('#produto')).toHaveAttribute('data-inspect','false');await expect(page.locator('.gj-specs dt').last()).toHaveText('93');await scrollTo(page,'produto',.95);await settle(page,1100);await expect(page.locator('#produto')).toHaveAttribute('data-inspect','true');await expect(page.locator('.gj-hot[aria-pressed=true]')).toHaveCount(0);await scrollTo(page,'produto',.2);await settle(page,1100);await expect(page.locator('#produto')).toHaveAttribute('data-inspect','false');});

test('final: somente FAQ e dados da empresa antes do contato', async ({page})=>{
 await openExperience(page);
 await expect(page.locator('.gj-parks,.gj-pk,.gj-channels')).toHaveCount(0);
 await expect(page.locator('#ajuda .gj-faq-question')).toHaveCount(6);
 await expect(page.locator('#ajuda .gj-help__company')).toContainText('54.012.434/0001-30');
 const q=page.locator('.gj-faq-question').first();
 await q.scrollIntoViewIfNeeded();await q.hover();
 await expect(q).toHaveAttribute('aria-expanded','true');
 await page.mouse.move(1,1);await expect(q).toHaveAttribute('aria-expanded','false');
 await q.focus();await page.keyboard.press('Enter');await expect(q).toHaveAttribute('aria-expanded','true');
 await page.keyboard.press('Escape');await expect(q).toHaveAttribute('aria-expanded','false');
 expect(await page.evaluate(()=>!!(document.getElementById('ajuda')!.compareDocumentPosition(document.getElementById('contato')!)&Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
});

 test('ticket: recorte serrilhado e contagem reversível do desconto', async ({page})=>{
 await page.setViewportSize({width:1440,height:900});await openExperience(page);
 const ticket=page.locator('.gj-ticket__print'),value=page.locator('.gj-ticket__discount-value');
 await scrollTo(page,'preco',.5);await expect(value).toHaveText('0');
 await scrollTo(page,'preco',.83);await settle(page,2300);const mid=Number(await value.textContent());expect(mid).toBeGreaterThan(0);expect(mid).toBeLessThan(50);
 await scrollTo(page,'preco',1);await expect(value).toHaveText('50',{timeout:5000});
 expect(await ticket.evaluate(el=>getComputedStyle(el).clipPath)).toContain('polygon(');
 await scrollTo(page,'preco',.83);await settle(page,2300);expect(Math.abs(Number(await value.textContent())-mid)).toBeLessThanOrEqual(1);
 await scrollTo(page,'preco',.5);await expect(value).toHaveText('0',{timeout:5000});
 });

 test('contato: marcas reais sem cards, patinete original e sem rua',async({page})=>{await openExperience(page);await expect(page.locator('.jf-a .jf-brand svg')).toHaveCount(3);await expect(page.locator('.jf-a .jf__lede,.jf__wheel,.gj-sky__road')).toHaveCount(0);await expect(page.locator('.jf__macro')).toHaveCount(1);await expect(page.locator('.jf__outline-glow')).toHaveCount(1);await expect(page.locator('.jf__ride')).toHaveCount(0);await expect(page.locator('.jf-a .jf-glow-sweep')).toHaveCount(2);});

test('contato: roda captura arrasto e o glow retorna no mesmo ponto de scroll',async({page})=>{
 await page.setViewportSize({width:1440,height:900});await openExperience(page);
 await scrollTo(page,'contato',.12);await settle(page,500);
 const macro=page.locator('.jf__macro'),hit=macro.locator('.jf-macro__hit');
 await expect(macro).toHaveAttribute('data-interactive','true');
 const box=await hit.boundingBox();if(!box)throw new Error('wheel target unavailable');
 const x=box.x+box.width/2,y=box.y+box.height/2;
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+100,y+70,{steps:10});
 await expect(macro).toHaveAttribute('data-dragging','true');
 expect(Math.abs(Number(await macro.evaluate(el=>el.style.getPropertyValue('--macro-orbit-y'))))).toBeGreaterThan(.1);
 await page.mouse.up();await expect(macro).toHaveAttribute('data-dragging','false');
 const read=()=>page.locator('#contato').evaluate(el=>el.style.getPropertyValue('--contact-glow'));
 const before=await read();await scrollTo(page,'contato',.6);await settle(page);await expect(macro).toHaveAttribute('data-interactive','false');
 await scrollTo(page,'contato',.12);await settle(page);expect(await read()).toBe(before);
});

test('product controls fade continuously and reversibly before parking', async ({page})=>{
  await openExperience(page);
  const read=()=>page.locator('#produto').evaluate(el=>{
    const pins=getComputedStyle(el.querySelector('.gj-spots')!);
    const flow=getComputedStyle(el.querySelector('.gj-product-flow')!);
    return {pins:Number(pins.opacity),flow:Number(flow.opacity),visible:pins.visibility,flowVisible:flow.visibility};
  });
  await scrollTo(page,'produto',.95);await settle(page);const full=await read();
  expect(full.pins).toBeCloseTo(1,2);expect(full.flow).toBeCloseTo(1,2);
  await scrollTo(page,'produto',.90);await settle(page);const back=await read();
  expect(back.pins).toBeGreaterThan(.1);expect(back.pins).toBeLessThan(.9);
  expect(back.flow).toBeCloseTo(back.pins,2);expect(back.visible).toBe('visible');expect(back.flowVisible).toBe('visible');
  await scrollTo(page,'produto',.85);await settle(page);const gone=await read();
  expect(gone.pins).toBeCloseTo(0,2);expect(gone.flow).toBeCloseTo(0,2);
  await scrollTo(page,'produto',.90);await settle(page);const forward=await read();
  expect(forward.pins).toBeCloseTo(back.pins,2);expect(forward.flow).toBeCloseTo(back.flow,2);
});
