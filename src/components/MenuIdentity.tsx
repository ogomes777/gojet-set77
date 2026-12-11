'use client';
import { useEffect, useRef, useState } from 'react';
import { allowWebGL, isReduced } from '@/experience/motion';
import { rig } from '@/experience/scooter/rig';
import type { Pose } from '@/experience/scooter/pose';

/** Same menu composition, now with the shared, real-wheel scooter rig.
 * No extra renderer. Decorative, only alive while dialog is mounted. */
export default function MenuIdentity() {
  const host = useRef<HTMLDivElement>(null);
  const pose = useRef<Pose | null>(null);
  const [real, setReal] = useState(false);
  useEffect(() => {
    const el = host.current;
    if (!el || !allowWebGL() || isReduced()) return;
    let disposed = false, frame = 0, previous = 0, elapsed = 0;
    const release = rig.register(el, () => pose.current, 100);
    const tick = (now: number) => {
      if (disposed) return;
      if (document.hidden || isReduced()) { previous = now; frame = requestAnimationFrame(tick); return; }
      if (!previous || now - previous >= 31) {
        elapsed += previous ? Math.min(now - previous, 90) : 0;
        previous = now;
        const W = el.clientWidth, H = el.clientHeight, t = elapsed / 1000;
        const width = Math.min(W * (W < 700 ? 1.45 : .78), 1300);
        const heading = -Math.PI / 30;
        const speed = Math.max(90, W * .15);
        pose.current = { x: W * (W < 700 ? .78 : .65) + Math.sin(t * .6) * W * .018,
          y: H * .52 + Math.sin(t * 1.1) * H * .006, width, heading, pitch: 76,
          distance: t * speed, stand: 0, light: .2, opacity: .28 };
        rig.kick();
      }
      frame = requestAnimationFrame(tick);
    };
    const onRig = () => { if (!disposed && rig.failed) { setReal(false); pose.current = null; cancelAnimationFrame(frame); } };
    window.addEventListener('gojet:rig', onRig);
    void rig.load().then(ok => { if (!disposed && ok) { setReal(true); frame = requestAnimationFrame(tick); } });
    return () => { disposed = true; cancelAnimationFrame(frame); pose.current = null; release(); rig.kick(); window.removeEventListener('gojet:rig', onRig); };
  }, []);
  return (
    <div className="sfm__identity" data-rig={real ? '3d' : '2d'} aria-hidden="true">
      <div className="sfm__identity-street" />
      <div className="sfm__identity-wind"><i/><i/><i/></div>
      <div className="sfm__identity-scooter" />
      <div ref={host} className="sfm__identity-rig" />
    </div>
  );
}
