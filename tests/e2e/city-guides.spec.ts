import {test,expect,type Page}from'@playwright/test';
const city=async(page:Page,slug:string)=>{await page.goto(`/?lang=pt#cidade/${slug}`);await expect(page.locator('.gj-city-portal')).toBeVisible();};
test('guia de Anchieta: foto local, galeria ampliável e vizinhança',async({page})=>{
 await city(page,'anchieta');const portal=page.locator('.gj-city-portal');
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
 await page.locator('.gj-city-portal header button').first().click();await expect(video).toHaveCount(0);
});
test('cidade sem acervo identificado usa mapa, sem foto de outra cidade',async({page})=>{
 await city(page,'matinhos');await expect(page.locator('.gj-city-map')).toBeVisible();
 await expect(page.locator('.gj-city-hero-photo')).toHaveCount(0);await expect(page.locator('.gj-city-portal h1')).toContainText('Matinhos');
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
 await city(page,'sao-bernardo');await expect(page.locator('.gj-city-portal h1')).toContainText('São Bernardo do Campo');
 expect(await page.locator('.gj-city-portal').evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
 await page.screenshot({path:`qa/tmp/city-hero-${test.info().project.name}.png`});
});
