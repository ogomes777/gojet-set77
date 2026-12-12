import rulePartsJson from './ruleParts.json';
/**
 * Mídia do capítulo "Primeira corrida" (public/first-ride). Origem e licença em handoff/first-ride.
 * - Busto: derivado transcodificado do vídeo 4K de referência indicado pelo usuário + cérebro de vidro procedural
 *   (scripts/first-ride/build_media.py). Quadros all-intra: o seek por cursor/toque é instantâneo.
 * - Mergulho: still 2× da região do cérebro no quadro de frente (nítido no zoom do mergulho).
 * - Episódios: renders 3D originais com alfa (scripts/first-ride/rules/render.mjs), 1600×1200 e 800×600.
 */
export const BUST = {
  /** Recorte quadrado NATIVO do 4K no busto (2160²), mais 1440² e 1080²: nada ampliado. */
  sources: [
    { size: 2160, src: '/first-ride/first-ride-bust-2160.mp4' },
    { size: 1440, src: '/first-ride/first-ride-bust-1440.mp4' },
    { size: 1080, src: '/first-ride/first-ride-bust-1080.mp4' },
  ],
  poster: '/first-ride/first-ride-bust-poster.webp',
  meta: '/first-ride/first-ride-bust.json',
  /** Cor de fundo do estúdio no vídeo: o palco usa a mesma, sem borda visível. */
  studio: '#f1eff9',
  frames: 91,
  fps: 24,
  /** Largura/altura do quadro. */
  aspect: 1,
  /** Centro do cérebro no quadro (fração), média dos quadros; ancora o enquadramento. */
  brain: { x: 0.5, y: 0.236 },
  /**
   * Still do mergulho (scripts/first-ride/build_dive.py): região do cérebro no quadro de frente recomposta em 2× com o
   * cérebro renderizado nativo. Sobreposto ao vídeo, alinhado, enquanto a câmera está dentro da palavra (zoom de até 3.7×).
   */
  dive: { src: '/first-ride/first-ride-dive-brain.webp', frame: 30, x: 300 / 2160, y: 0, w: 1520 / 2160, h: 1120 / 2160 },
} as const;

export const RULE_VISUALS = [
  { id: 'idade', file: 'rule-01-age' },
  { id: 'cnh', file: 'rule-02-license' },
  { id: 'velocidade', file: 'rule-03-speed' },
  { id: 'pessoas', file: 'rule-04-rider' },
  { id: 'alcool', file: 'rule-05-alcohol' },
  { id: 'fim', file: 'rule-06-parking' },
] as const;

/** Peças de cada cena (renders em camadas, mesma luz do quadro final) para a cena se montar na tela. Gerado por scripts/first-ride/rules. */
export type RulePart = { id: string; file: string; file800: string; x: number; y: number; w: number; h: number; depth: number; order: number };
export type RuleParts = { w: number; h: number; parts: RulePart[]; ground?: RulePart };
export const RULE_PARTS = rulePartsJson as Record<string, RuleParts>;

export const ruleSrc = (file: string) => ({ src: `/first-ride/${file}.webp`, srcSet: `/first-ride/${file}-800.webp 800w, /first-ride/${file}.webp 1600w` });
