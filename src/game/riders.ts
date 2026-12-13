export const RIDERS = [
  { id: 'lia', name: 'Lia', role: 'Arte em movimento', color: '#b5f36b', skin: '#b87950', hair: '#271b24', style: 'braids' },
  { id: 'kai', name: 'Kai', role: 'A rua tem ritmo', color: '#66c9ff', skin: '#e6ae82', hair: '#252b39', style: 'crop' },
  { id: 'ravi', name: 'Ravi', role: 'Seu próximo caminho', color: '#ff9278', skin: '#704936', hair: '#1d1821', style: 'curls' },
] as const;
export type RiderId = (typeof RIDERS)[number]['id'];
export interface Look { rider: RiderId; color: string; skin: string }
export const OUTFITS = ['#b5f36b', '#66c9ff', '#ff9278', '#bca4ff', '#faf4df', '#ffce61'];
export const SKINS = ['#f2c7a4', '#e6ae82', '#b87950', '#8b583b', '#704936'];
export const defaultLook: Look = { rider: 'lia', color: RIDERS[0].color, skin: RIDERS[0].skin };
