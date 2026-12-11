import { test, expect } from '@playwright/test';

test('movimento reduzido: hero estático, marca visível, sem ponte nem patinete animado', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto('/?lang=pt'); await page.waitForTimeout(800);
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced');
  const h = await page.locator('#top').evaluate((el) => el.getBoundingClientRect().height);
  expect(h).toBeLessThanOrEqual(901);
  await expect(page.locator('#hero-title')).toBeVisible();
  await expect(page.locator('.gj-advance')).toBeVisible();
  expect(await page.locator('#top video').evaluate((el: HTMLVideoElement) => el.paused)).toBe(true);
  await ctx.close();
});

test('sem WebGL: modo leve automático e imagens no lugar do 3D', async ({ page }) => {
  await page.goto('/?webgl=0&lang=pt'); await page.waitForTimeout(800);
  await expect(page.locator('html')).toHaveAttribute('data-webgl', '0');
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'lite');
  expect(await page.locator('canvas.gj-rig').count()).toBe(0);
  await page.evaluate(() => window.scrollTo(0, 1e7));
  await page.locator('.gj-advance').click();
  await expect(page.locator('html')).toHaveAttribute('data-gj-hero-unlocked', 'true');
  await page.locator('#produto').scrollIntoViewIfNeeded();
  await expect(page.locator('.gj-product__img')).toBeVisible();
  await expect(page.locator('.gj-hot')).toHaveCount(6);
});

test('modo leve escolhido no menu persiste', async ({ page }) => {
  await page.goto('/?lang=pt'); await page.waitForTimeout(600);
  await page.locator('.sfh__right .sfh__burger').click();
  await Promise.all([page.waitForNavigation(), page.locator('.sfm__motion button').nth(1).click()]);
  await page.waitForTimeout(500);
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'lite');
  await page.evaluate(() => localStorage.removeItem('gojet:motion'));
});
