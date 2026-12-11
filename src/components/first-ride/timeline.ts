/**
 * "Primeira corrida": matemática pura da timeline (sem DOM). Mesmo progresso => mesmo estado,
 * por isso subir a página reproduz exatamente o caminho da descida (animação reversível).
 * Proporções seguem o storyboard do handoff; o track horizontal usa a largura real medida.
 */
import { clamp, ramp } from '@/experience/motion';

export const EPISODES = 6;
/** Janela da galeria no progresso do capítulo. */
export const GALLERY_FROM = 0.5;
export const GALLERY_TO = 0.86;

export type FirstRideState = {
  p: number;
  /** Título "Primeira corrida." sobre a noite. */
  title: number;
  /** Varredura de luz azul no título (mesma do HowTo). */
  sweep: number;
  /** Escala do recorte tipográfico (portal pelas letras). */
  portal: number;
  zoom: number;
  /** Capa noturna com as letras vazadas: 1 = cobre o palco, 0 = sumiu. */
  cover: number;
  /** Estúdio claro (fundo do vídeo) e busto. */
  studio: number;
  figure: number;
  /** Aproximação no cérebro. */
  focus: number;
  dive: number;
  /** Entrada/saída da galeria e posição contínua 0..1 no track. */
  gallery: number;
  track: number;
  /** Fração da passagem entre dois episódios (0 pousado → 1 chegou) e sua intensidade (pico no meio). */
  pass: number;
  move: number;
  /** Índice contínuo do episódio em foco (0..5). */
  episode: number;
  x: number;
  /** Saída: câmera desce, cena humana dissolve, fundo vira o papel do Preço. */
  exit: number;
  paper: number;
  /** Tom sob o header. */
  tone: 'dark' | 'light';
  phase: 'title' | 'portal' | 'figure' | 'gallery' | 'exit' | 'all';
};

export function firstRideTimeline(raw: number, travel: number, reduced = false, zoomMax = 42): FirstRideState {
  const p = clamp(Number.isFinite(raw) ? raw : 0);
  if (reduced) {
    return { p, title: 1, sweep: 1, portal: 0, zoom: 1, cover: 0, studio: 1, figure: 1, dive: 0, focus: 0, gallery: 1, track: 0, pass: 0, move: 0, episode: 0, x: 0, exit: 0, paper: 0, tone: 'light', phase: 'all' };
  }
  const portal = ramp(p, 0.19, 0.29);
  const cover = 1 - ramp(p, 0.255, 0.3);
  const g = clamp((p - GALLERY_FROM) / (GALLERY_TO - GALLERY_FROM));
  // cada episódio "pousa" no centro (pausa de leitura) e o percurso entre eles é suave — contínuo e reversível
  const seg = g * (EPISODES - 1), i = Math.min(EPISODES - 2, Math.floor(seg));
  const u = ramp(seg - i, 0.3, 0.7);
  const track = (i + u) / (EPISODES - 1);
  const exit = ramp(p, 0.88, 1);
  return {
    p,
    title: ramp(p, 0, 0.09),
    sweep: ramp(p, 0.08, 0.19),
    portal,
    // crescimento exponencial: a letra parece vir até a câmera, não "dar zoom".
    zoom: Math.pow(Math.max(2, zoomMax), portal),
    cover,
    studio: ramp(p, 0.17, 0.27),
    figure: ramp(p, 0.2, 0.25) * (1 - ramp(p, 0.9, 0.985)),
    /** Saída de dentro do cérebro: 1 = câmera dentro do ponto final/cérebro, 0 = busto inteiro. */
    dive: 1 - ramp(p, 0.23, 0.4),
    focus: ramp(p, 0.36, 0.44) * (1 - ramp(p, 0.45, 0.51)),
    gallery: ramp(p, 0.45, 0.52) * (1 - ramp(p, 0.93, 0.995)),
    track,
    pass: u,
    move: 4 * u * (1 - u) * ramp(p, 0.47, 0.52) * (1 - ramp(p, 0.86, 0.9)),
    episode: track * (EPISODES - 1),
    x: -Math.max(0, travel) * track,
    exit,
    paper: ramp(p, 0.9, 1),
    tone: cover > 0.5 ? 'dark' : 'light',
    phase: p < 0.19 ? 'title' : p < 0.3 ? 'portal' : p < 0.48 ? 'figure' : p < 0.88 ? 'gallery' : 'exit',
  };
}

/** Profundidade de um card pela distância (em larguras de card) ao centro do palco. */
export function cardDepth(d: number) {
  const a = Math.min(1.6, Math.abs(d));
  return {
    rotate: Math.max(-1, Math.min(1, d)) * -24,
    scale: 1 - 0.16 * Math.min(1, a),
    lift: a * a * 4,
    alpha: clamp(1 - Math.max(0, a - 0.35) * 0.95),
    reveal: clamp(1 - a * 1.9),
  };
}

/** Batimento duplo (lub-dub) 0..1 para o brilho do cérebro, período em segundos. */
export function heartbeat(t: number, period = 1.15) {
  const x = ((t % period) + period) % period / period;
  const bump = (c: number, w: number) => Math.exp(-(((x - c) / w) ** 2));
  return Math.min(1, bump(0.08, 0.045) + 0.62 * bump(0.27, 0.06));
}

/** Respiração lenta 0..1 (inspira mais rápido que expira). */
export function breath(t: number, period = 4.8) {
  const x = ((t % period) + period) % period / period;
  return x < 0.42 ? ramp(x, 0, 0.42) : 1 - ramp(x, 0.42, 1);
}
