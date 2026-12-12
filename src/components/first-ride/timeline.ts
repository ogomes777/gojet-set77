/**
 * "Primeira corrida": matemática pura da timeline (sem DOM). Mesmo progresso => mesmo estado,
 * por isso subir a página reproduz exatamente o caminho da descida (animação reversível).
 * Proporções seguem o storyboard do handoff; o track horizontal usa a largura real medida.
 */
import { clamp, ramp } from '@/experience/motion';

/** Seis episódios + o painel final de guias (capacete e links), todos na mesma galeria horizontal. */
export const EPISODES = 6;
export const PANELS = EPISODES + 1;
/** Janela da galeria no progresso do capítulo. */
export const GALLERY_FROM = 0.38;
export const GALLERY_TO = 0.885;

export type FirstRideState = {
  p: number;
  /** Título "Primeira corrida." sobre a noite (surge rápido). */
  title: number;
  /** Varredura de luz azul no título. */
  sweep: number;
  /** Subtítulo "Seis coisas para guardar na cabeça.". */
  kicker: number;
  /** Escala do recorte tipográfico (portal pelas letras). */
  portal: number;
  zoom: number;
  /** Capa noturna com as letras vazadas: 1 = cobre o palco, 0 = sumiu. */
  cover: number;
  /** Estúdio claro (fundo do vídeo) e busto. */
  studio: number;
  figure: number;
  /** Saída de dentro do cérebro: 1 = câmera dentro do ponto final/cérebro, 0 = busto inteiro. Acontece uma vez só. */
  dive: number;
  /** Dica de cursor/toque. */
  hint: number;
  /** Entrada/saída da galeria e posição contínua 0..1 no track. */
  gallery: number;
  track: number;
  /** Índice contínuo do painel em foco (0..PANELS-1). */
  episode: number;
  /** Posição linear (sem pausas) na galeria: guia a luz que atravessa a copy enquanto o painel está pousado. */
  scan: number;
  /** Câmera em travelling entre painéis: 0 pousada, 1 no meio do deslocamento (abre, gira para o lado da viagem). */
  move: number;
  x: number;
  /** Saída: câmera desce, cena humana dissolve, fundo vira o papel do Preço. */
  exit: number;
  paper: number;
  /** Tom sob o header. */
  tone: 'dark' | 'light';
  phase: 'title' | 'portal' | 'figure' | 'gallery' | 'exit' | 'all';
};

/** Progresso p em que o painel i está pousado no centro (para levar o foco do teclado até ele). */
export function panelProgress(i: number) {
  const seg = Math.max(0, Math.min(PANELS - 1, i));
  return GALLERY_FROM + (seg / (PANELS - 1)) * (GALLERY_TO - GALLERY_FROM);
}

export function firstRideTimeline(raw: number, travel: number, reduced = false, zoomMax = 42): FirstRideState {
  const p = clamp(Number.isFinite(raw) ? raw : 0);
  if (reduced) {
    return { p, title: 1, sweep: 1, kicker: 1, portal: 0, zoom: 1, cover: 0, studio: 1, figure: 1, dive: 0, hint: 0, gallery: 1, track: 0, episode: 0, scan: 0, move: 0, x: 0, exit: 0, paper: 0, tone: 'light', phase: 'all' };
  }
  const portal = ramp(p, 0.135, 0.22);
  const cover = 1 - ramp(p, 0.195, 0.235);
  const g = clamp((p - GALLERY_FROM) / (GALLERY_TO - GALLERY_FROM));
  // cada painel "pousa" no centro (pausa de leitura) e o percurso entre eles é suave — contínuo e reversível
  const seg = g * (PANELS - 1), i = Math.min(PANELS - 2, Math.floor(seg));
  const step = ramp(seg - i, 0.32, 0.68);
  const track = (i + step) / (PANELS - 1);
  return {
    p,
    title: ramp(p, 0, 0.03),
    sweep: ramp(p, 0.02, 0.075),
    kicker: ramp(p, 0.045, 0.08) * (1 - ramp(p, 0.115, 0.133)),
    portal,
    // crescimento exponencial: a letra parece vir até a câmera, não "dar zoom".
    zoom: Math.pow(Math.max(2, zoomMax), portal),
    cover,
    studio: ramp(p, 0.12, 0.2),
    figure: ramp(p, 0.14, 0.18) * (1 - ramp(p, 0.915, 0.985)),
    dive: 1 - ramp(p, 0.165, 0.31),
    hint: ramp(p, 0.25, 0.28) * (1 - ramp(p, 0.33, 0.36)),
    gallery: ramp(p, 0.33, 0.385) * (1 - ramp(p, 0.9, 0.955)),
    track,
    episode: track * (PANELS - 1),
    scan: seg,
    move: Math.sin(Math.PI * step) * ramp(p, 0.33, 0.385),
    x: -Math.max(0, travel) * track,
    exit: ramp(p, 0.895, 1),
    paper: ramp(p, 0.905, 1),
    tone: cover > 0.5 ? 'dark' : 'light',
    phase: p < 0.135 ? 'title' : p < 0.235 ? 'portal' : p < 0.36 ? 'figure' : p < 0.895 ? 'gallery' : 'exit',
  };
}

/** Profundidade de um card pela distância (em larguras de card) ao centro do palco. */
export function cardDepth(d: number) {
  const a = Math.min(1.6, Math.abs(d));
  return {
    rotate: Math.max(-1, Math.min(1, d)) * -18,
    scale: 1 - 0.16 * Math.min(1, a),
    lift: a * a * 4,
    alpha: clamp(1 - Math.max(0, a - 0.35) * 0.95),
    // some devagar ao sair do centro: nada de texto "piscando" entre painéis
    reveal: clamp(1 - Math.max(0, a - 0.1) * 1.45),
  };
}

/**
 * Brilho que atravessa o texto principal enquanto o painel está pousado no centro:
 * posição 0..1 da faixa de luz e intensidade (sino) — longo e forte, sem piscar.
 */
export function copyGlow(d: number) {
  const pos = clamp((0.45 - d) / 0.9);
  return { pos, power: Math.sin(Math.PI * pos) };
}

/** Respiração lenta 0..1 (inspira mais rápido que expira). */
export function breath(t: number, period = 4.8) {
  const x = ((t % period) + period) % period / period;
  return x < 0.42 ? ramp(x, 0, 0.42) : 1 - ramp(x, 0.42, 1);
}
