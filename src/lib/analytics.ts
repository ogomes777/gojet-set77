/** Instrumentação local SEM PII e sem envio externo (portada/reduzida da SimFly): eventos só em window.__gjEvents para QA. */
export type EventName = 'lang' | 'theme' | 'motion_mode' | 'app_click' | 'support_click' | 'city_open' | 'city_select' | 'promo_copy' | 'video_play' | 'video_end' | 'nav' | 'globe_drag' | 'product_rotate' | 'hotspot';
type Params = Record<string, string | number | boolean | undefined>;
declare global { interface Window { __gjEvents?: { name: EventName; params?: Params; at: number }[] } }
export function track(name: EventName, params?: Params) {
  if (typeof window === 'undefined') return;
  (window.__gjEvents ??= []).push({ name, params, at: Math.round(performance.now()) });
}
