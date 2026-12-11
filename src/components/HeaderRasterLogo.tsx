'use client';
import { useEffect, useRef, useState } from 'react';
import GoJetLogo from './GoJetLogo';

/** Rasteriza a própria assinatura GOJET em PNG RGBA, sem fundo, após carregar Manrope local.
 * Não inventa uma marca oficial da JET. O menu mantém a assinatura original. */
export default function HeaderRasterLogo() {
  const probe = useRef<HTMLSpanElement>(null);
  const [png, setPng] = useState<{ light: string; dark: string; jet: string; ratio: number } | null>(null);
  useEffect(() => {
    let cancelled = false;
    const render = async () => {
      await document.fonts.ready;
      if (!probe.current || cancelled) return;
      const el = probe.current.querySelector<HTMLElement>('.gj-logo');
      if (!el) return;
      const family = getComputedStyle(el).fontFamily;
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d'); if (!ctx) return;
      const size = 96, font = '760 ' + size + 'px ' + family, spacing = -size * .065;
      const prepare = () => { ctx.font = font; ctx.textBaseline = 'alphabetic'; };
      prepare();
      const chars = 'GOJET'.split('');
      const widths = chars.map(c => ctx.measureText(c).width);
      const pad = 8;
      canvas.width = Math.ceil(widths.reduce((a,b) => a+b,0) + spacing*4 + pad*2);
      canvas.height = 112;
      const draw = (ink: string, blue: string, jetOnly = false) => {
        ctx.clearRect(0, 0, canvas.width, canvas.height); prepare();
        let x = pad;
        chars.forEach((c,i) => { ctx.fillStyle = i < 2 ? ink : blue; if (!jetOnly || i >= 2) ctx.fillText(c, x, 88); x += widths[i] + spacing; });
        return canvas.toDataURL('image/png');
      };
      const dark = draw('#13243b','#0f2a4f'), light = draw('#ffffff','#16478c');
      const jet = draw('transparent','#ffffff',true);
      if (!cancelled) setPng({ light, dark, jet, ratio: canvas.width / canvas.height });
    };
    void render().catch(() => {});
    return () => { cancelled = true; };
  }, []);
  return <span className="sfh__raster" aria-hidden="true" data-ready={png ? 'true' : undefined}>
    <span ref={probe} className="sfh__raster-probe"><GoJetLogo /></span>
    {png && <><img className="sfh__raster-light" src={png.light} alt="" /><img className="sfh__raster-dark" src={png.dark} alt="" /><span className="sfh__raster-sweep" style={{ aspectRatio: png.ratio, maskImage: `url("${png.jet}")`, WebkitMaskImage: `url("${png.jet}")` }} /></>}
  </span>;
}
