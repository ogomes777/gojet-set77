import { describe, expect, it } from 'vitest';
import { breath, cardDepth, copyGlow, firstRideTimeline, panelProgress, EPISODES, PANELS } from '@/components/first-ride/timeline';
import pt from '@/i18n/messages/pt';
import en from '@/i18n/messages/en';
import es from '@/i18n/messages/es';
import it_ from '@/i18n/messages/it';
import fr from '@/i18n/messages/fr';
import de from '@/i18n/messages/de';
import ja from '@/i18n/messages/ja';
import zh from '@/i18n/messages/zh';
import ko from '@/i18n/messages/ko';
import { PRODUCT } from '@/content/jet';
import { RULE_VISUALS } from '@/content/firstRide';

describe('firstRideTimeline', () => {
  it('é determinística e reversível: mesmo progresso, mesmo estado', () => {
    for (let i = 0; i <= 100; i++) {
      const p = i / 100;
      expect(firstRideTimeline(p, 2400)).toEqual(firstRideTimeline(p, 2400));
    }
  });
  it('começa só com o título sobre a noite e termina no papel do Preço', () => {
    expect(firstRideTimeline(0.03, 2000).title).toBe(1); // surge rápido
    const a = firstRideTimeline(0.1, 2000);
    expect(a.cover).toBe(1); expect(a.figure).toBe(0); expect(a.gallery).toBe(0); expect(a.tone).toBe('dark');
    const z = firstRideTimeline(1, 2000);
    expect(z.paper).toBe(1); expect(z.figure).toBe(0); expect(z.gallery).toBe(0); expect(z.tone).toBe('light');
  });
  it('atravessa as letras antes de revelar o busto', () => {
    const s = firstRideTimeline(0.22, 2000);
    expect(s.zoom).toBeGreaterThan(30); expect(s.cover).toBeLessThan(0.5); expect(s.studio).toBe(1);
    expect(firstRideTimeline(0.145, 2000).dive).toBeGreaterThan(0.9);
    expect(firstRideTimeline(0.33, 2000).dive).toBe(0);
  });
  it('o track percorre exatamente a largura medida, sem passar dos extremos', () => {
    expect(firstRideTimeline(0.3, 3000).x).toBeCloseTo(0);
    expect(firstRideTimeline(0.95, 3000).x).toBeCloseTo(-3000);
    expect(firstRideTimeline(0.95, -50).x).toBeCloseTo(0);
    expect(PANELS).toBe(EPISODES + 1);
    for (let i = 0; i < PANELS; i++) expect(firstRideTimeline(panelProgress(i), 3000).episode).toBeCloseTo(i);
  });
  it('modo reduzido mostra tudo sem pin, zoom ou deslocamento', () => {
    const r = firstRideTimeline(0.6, 3000, true);
    expect(r).toMatchObject({ title: 1, figure: 1, gallery: 1, x: 0, zoom: 1, cover: 0, phase: 'all' });
  });
  it('trata progresso inválido', () => {
    expect(firstRideTimeline(Number.NaN, 100).p).toBe(0);
    expect(firstRideTimeline(9, 100).p).toBe(1);
  });
});

describe('profundidade, pulso e respiração', () => {
  it('card central é pleno e os vizinhos recuam simetricamente', () => {
    expect(cardDepth(0)).toMatchObject({ rotate: -0, scale: 1, alpha: 1, reveal: 1 });
    expect(cardDepth(1).rotate).toBeCloseTo(-cardDepth(-1).rotate);
    expect(cardDepth(1).scale).toBeLessThan(1);
  });
  it('respiração fica entre 0 e 1; brilho do texto é máximo no centro e some nas bordas', () => {
    for (let t = 0; t < 10; t += 0.05) { expect(breath(t)).toBeGreaterThanOrEqual(0); expect(breath(t)).toBeLessThanOrEqual(1); }
    expect(copyGlow(0).power).toBeCloseTo(1);
    expect(copyGlow(0.6).power).toBeCloseTo(0);
    expect(copyGlow(-0.6).power).toBeCloseTo(0);
  });
});

describe('conteúdo da Primeira corrida', () => {
  const all = { pt, en, es, it: it_, fr, de, ja, zh, ko };
  it('título sem "Antes da" e seis fatos em todos os idiomas', () => {
    expect(`${pt.rules.t1} ${pt.rules.t2}`).toBe('Primeira corrida.');
    for (const [lang, m] of Object.entries(all)) {
      expect(m.rules.rows, lang).toHaveLength(6);
      expect(m.rules.kicker.length, lang).toBeGreaterThan(4);
      expect(m.rules.hintPointer.length, lang).toBeGreaterThan(4);
      expect(m.rules.hintTouch.length, lang).toBeGreaterThan(4);
      expect(`${m.rules.t1} ${m.rules.t2}`, lang).not.toMatch(/antes|before|avant|vor der|prima della/i);
    }
  });
  it('valores críticos estáveis: 18 e o limite do sistema (20), nunca 1 nem o de fábrica', () => {
    expect(PRODUCT.limitKmh).toBe(20);
    expect(pt.rules.rows[0].v).toContain('18');
    expect(pt.rules.rows[2].v).toContain('{kmh}');
  });
  it('um visual por episódio, na ordem do storyboard', () => {
    expect(RULE_VISUALS.map((v) => v.id)).toEqual(['idade', 'cnh', 'velocidade', 'pessoas', 'alcool', 'fim']);
  });
});

describe('primeira corrida: câmera em travelling', () => {
  it('pousa parada em cada painel e se move no meio do caminho', () => {
    for (let i = 0; i < PANELS; i++) expect(firstRideTimeline(panelProgress(i), 1000).move).toBeCloseTo(0, 5);
    const mid = (panelProgress(2) + panelProgress(3)) / 2;
    expect(firstRideTimeline(mid, 1000).move).toBeGreaterThan(0.9);
  });
});

describe('primeira corrida: título surge na entrada do capítulo', () => {
  it('começa a revelar antes de fixar e está inteiro ao fixar', () => {
    expect(firstRideTimeline(0, 1000, false, 42, 0).title).toBe(0);
    const mid = firstRideTimeline(0, 1000, false, 42, 0.6).title;
    expect(mid).toBeGreaterThan(0.2); expect(mid).toBeLessThan(1);
    expect(firstRideTimeline(0, 1000, false, 42, 1).title).toBe(1);
  });
});

describe('copy dos painéis', () => {
  it('revela com a chegada do painel e volta ao rolar para trás', async () => {
    const { copyIn } = await import('@/components/first-ride/timeline');
    expect(copyIn(2, 0.5, 1.4)).toBe(0);
    expect(copyIn(2, 0.5, 1.8)).toBeGreaterThan(0.3);
    expect(copyIn(2, 0.5, 2)).toBe(1);
    expect(copyIn(0, 0.34, 0)).toBe(0);
    expect(copyIn(0, 0.41, 0)).toBe(1);
  });
});
