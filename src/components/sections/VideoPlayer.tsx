'use client';
import { useEffect, useRef, useState } from 'react';
import { useM } from '@/i18n';
import { track } from '@/lib/analytics';

/**
 * Vídeo instrucional (jet-como-usar-1080.mp4, fornecido no pacote V8): SEM autoplay, preload="none" + pôster,
 * carregado só perto da tela; o som só começa por ação do usuário. Controles nativos completos após o primeiro play
 * (teclado, legenda do sistema, tela cheia). Alternativa em texto = passo a passo OFICIAL (a transcrição literal não foi revisada).
 */
export default function VideoPlayer() {
  const m = useM();
  const box = useRef<HTMLDivElement>(null), v = useRef<HTMLVideoElement>(null);
  const [near, setNear] = useState(false);
  const [started, setStarted] = useState(false);
  const [text, setText] = useState(false);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: '400px 0px' });
    io.observe(el);
    const pause = () => { if (v.current && !v.current.paused && document.hidden) v.current.pause(); };
    document.addEventListener('visibilitychange', pause);
    return () => { io.disconnect(); document.removeEventListener('visibilitychange', pause); };
  }, []);
  const play = () => {
    const el = v.current; if (!el) return;
    el.muted = false; el.controls = true; setStarted(true);
    void el.play().then(() => track('video_play', { id: 'como-usar' })).catch(() => { el.controls = true; });
  };
  return (
    <div className="gj-video" ref={box}>
      <div className="gj-video__head">
        <h3>{m.howto.video.t}</h3>
        <span className="gj-video__dur">{m.howto.video.duration}</span>
      </div>
      <div className="gj-video__frame" data-started={started}>
        <video ref={v} poster="/media/jet-como-usar-poster.webp" preload="none" playsInline aria-label={m.howto.video.label}
          src={near ? '/media/jet-como-usar-1080.mp4' : undefined} onEnded={() => track('video_end', { id: 'como-usar' })} />
        {!started && (
          <button type="button" className="gj-video__play" onClick={play}>
            <svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="23" fill="none" stroke="currentColor" strokeWidth="1.2" /><path d="M19 15.5v17l14-8.5z" fill="currentColor" /></svg>
            <span>{m.howto.video.play}</span>
          </button>
        )}
      </div>
      <p className="gj-fine">{m.howto.video.note}</p>
      <button type="button" className="gj-btn gj-video__tbtn" aria-expanded={text} aria-controls="gj-ten" onClick={() => setText((t) => !t)}>{text ? m.howto.video.transcriptClose : m.howto.video.transcript}</button>
      <div id="gj-ten" className="gj-ten" hidden={!text}>
        <p className="gj-fine">{m.howto.video.transcriptNote}</p>
        <ol>{m.howto.ten.map((s, i) => <li key={i}>{s}</li>)}</ol>
      </div>
    </div>
  );
}
