'use client';
import { createStore } from '@/experience/store';
/** Estado discreto do explorador de cidades (seleção, busca, filtro). O giro/zoom contínuos ficam em refs, fora do React. */
export const globeUi = createStore<{ selected: number; query: string; uf: string; open: boolean; zoomReq: number; resetReq: number }>({ selected: -1, query: '', uf: '', open: false, zoomReq: 0, resetReq: 0 });
