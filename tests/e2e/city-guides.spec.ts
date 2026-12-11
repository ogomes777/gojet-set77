import {test,expect,type Page}from'@playwright/test';
const city=async(page:Page,slug:string)=>{await page.goto(`/?lang=pt#cidade/${slug}`);await expect(page.locator('.gj-city-portal:not(.gj-topic-portal)')).toBeVisible();};
test('guia de Anchieta: foto local, galeria ampliável e vizinhança',async({page})=>{
 await city(page,'anchieta');const portal=page.locator('.gj-city-portal:not(.gj-topic-portal)');
 await expect(portal.locator('h1')).toContainText('Anchieta');
 await expect(portal.locator('.gj-city-hero-photo')).toHaveAttribute('src',/^\/cities\/anchieta\//);
 await expect(portal.locator('.gj-city-story')).toContainText('Castelhanos');
 await expect(portal.locator('.gj-city-gallery figure')).toHaveCount(3);
 await portal.locator('.gj-city-gallery button').first().click();
 await expect(page.locator('.gj-city-lightbox')).toBeVisible();
 await page.keyboard.press('ArrowRight');await expect(page.locator('.gj-city-lightbox__controls')).toContainText('2 / 3');
 await page.keyboard.press('Escape');await expect(page.locator('.gj-city-lightbox')).not.toBeVisible();await expect(portal).toBeVisible();
 await portal.locator('.gj-city-nearby button').filter({hasText:'Guarapari'}).click();
 await expect(portal.locator('h1')).toContainText('Guarapari');await expect(page).toHaveURL(/#cidade\/guarapari$/);
 expect(await portal.evaluate(e=>e.scrollTop)).toBeLessThan(10);
});
test('vídeo certo por cidade, carregado sob demanda e sem autoplay',async({page})=>{
 await city(page,'curitiba');const video=page.locator('.gj-city-films video');
 await expect(video).toHaveAttribute('preload','none');await expect(video).not.toHaveAttribute('autoplay','');
 await expect(video.locator('source')).toHaveAttribute('src','/cities/curitiba/video-01.mp4');
 await page.locator('.gj-city-portal:not(.gj-topic-portal) header button').first().click();await expect(video).toHaveCount(0);
});
test('cidade sem acervo identificado usa mapa, sem foto de outra cidade',async({page})=>{
 await city(page,'matinhos');await expect(page.locator('.gj-city-map')).toBeVisible();
 await expect(page.locator('.gj-city-hero-photo')).toHaveCount(0);await expect(page.locator('.gj-city-portal:not(.gj-topic-portal) h1')).toContainText('Matinhos');
 await expect(page.locator('.gj-city-story')).toContainText('Paraná');
});
test('globo revela 52 conexões e 53 pontos no enquadramento do Brasil',async({page})=>{
 await page.goto('/?lang=pt');await page.locator('.gj-advance').click();
 await expect(page.locator('html')).toHaveAttribute('data-gj-hero-unlocked','true');
 await page.evaluate(()=>{const el=document.getElementById('rotas-preview')!;scrollTo(0,el.offsetTop+(el.offsetHeight-innerHeight)*.85);});
 const canvas=page.locator('.gj-cont__globe');
 await expect(canvas).toHaveAttribute('data-network-cities','53');await expect(canvas).toHaveAttribute('data-network-arcs','52');await expect(canvas).toHaveAttribute('data-drawn-arcs','52');await expect(canvas).toHaveAttribute('data-city-markers','53');
 await page.screenshot({path:`qa/tmp/city-globe-${test.info().project.name}.png`});
});
test('o guia preserva leitura em mobile e não tem overflow horizontal',async({page})=>{
 await city(page,'sao-bernardo');await expect(page.locator('.gj-city-portal:not(.gj-topic-portal) h1')).toContainText('São Bernardo do Campo');
 expect(await page.locator('.gj-city-portal:not(.gj-topic-portal)').evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
 await page.screenshot({path:`qa/tmp/city-hero-${test.info().project.name}.png`});
});
test('cidade usa scroll próprio reversível e download nas lojas',async({page})=>{
 await city(page,'anchieta');const portal=page.locator('.gj-city-portal:not(.gj-topic-portal)');
 await expect(portal).toHaveAttribute('data-story-ready','true');
 await portal.locator('.gj-city-hero-copy a').click();const stores=page.locator('.gj-store-dialog');await expect(stores).toBeVisible();
 await expect(stores.getByRole('link',{name:/App Store/})).toHaveAttribute('href',/apps.apple.com/);
 await expect(stores.getByRole('link',{name:/Google Play/})).toHaveAttribute('href',/play.google.com/);
 await page.keyboard.press('Escape');await expect(portal).toBeVisible();
 await portal.evaluate(e=>e.scrollTop=1000);await expect.poll(()=>portal.evaluate(e=>Number(e.style.getPropertyValue('--city-travel')))).toBe(1);
 await portal.evaluate(e=>e.scrollTop=0);await expect.poll(()=>portal.evaluate(e=>Number(e.style.getPropertyValue('--city-travel')))).toBe(0);
 await portal.getByRole('link',{name:'Explorar ↗'}).first().click();await expect(page.locator('.gj-topic-portal')).toBeVisible();
 await expect(page).toHaveURL(/#guia\/onde-estacionar$/);await page.keyboard.press('Escape');await expect(page).toHaveURL(/#cidade\/anchieta$/);await expect(portal).toBeVisible();
});
test('cidades usam navbar sem X, vidro nas lojas e o tema escolhido',async({page})=>{
 await city(page,'anchieta');const portal=page.locator('.gj-city-portal:not(.gj-topic-portal)');
 await expect(portal.locator('.gj-portal-nav')).toBeVisible();await expect(portal.locator('.gj-portal-nav button')).toHaveCount(2);
 await expect(portal.locator('.gj-city-hero-copy')).not.toContainText('Mobilidade na cidade');
 await portal.getByRole('switch').click();await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
 await expect.poll(()=>portal.evaluate(e=>getComputedStyle(e).backgroundColor)).toBe('rgb(10, 20, 36)');
 await portal.getByRole('switch').click();await expect(page.locator('html')).toHaveAttribute('data-theme','light');
 await expect.poll(()=>portal.evaluate(e=>getComputedStyle(e).backgroundColor)).toBe('rgb(245, 247, 250)');
 await portal.locator('.gj-city-app').click();await expect(page.locator('.gj-store-dialog .gj-store-mark')).toHaveCount(2);
 await expect(page.locator('.gj-store-dialog a').first()).toHaveAttribute('href',/apps.apple.com/);
 await expect(page.locator('.gj-store-dialog a').last()).toHaveAttribute('href',/play.google.com/);
 await page.locator('.gj-store-close').click();await expect(portal).toBeVisible();
});
