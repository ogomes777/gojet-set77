'use client';
import { useEffect } from 'react';
import { ui, readMotion, allowWebGL } from '@/experience/motion';
import { rig } from '@/experience/scooter/rig';
import { useM, useLang } from '@/i18n';
import Cursor from './Cursor';
import TextReact from './TextReact';
import CityPortal from './CityPortal';
import AppDownload from './AppDownload';
import GuidePortal from './GuidePortal';

/** Raiz da experiência: aplica as preferências lidas antes do paint (data-motion/data-webgl), pré-carrega o rig 3D ocioso e monta os efeitos globais. */
export default function ExperienceRoot() {
  const m = useM(); const lang = useLang();
  useEffect(() => {
    const d = document.documentElement;
    ui.set({ motion: readMotion(), webgl: d.dataset.webgl !== '0' });
    if (allowWebGL()) {
      const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: object) => number }).requestIdleCallback;
      const go = () => void rig.load();
      if (idle) idle(go, { timeout: 2500 }); else setTimeout(go, 1200);
    }
  }, []);
  useEffect(() => { document.title = m.meta.title; document.querySelector('meta[name="description"]')?.setAttribute('content', m.meta.description); }, [m, lang]);
  return (<><Cursor /><TextReact /><CityPortal /><GuidePortal /><AppDownload /></>);
}
