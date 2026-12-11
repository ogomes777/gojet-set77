'use client';
import {guideHref} from '@/content/guides';
import {AppDownloadLink} from '../AppDownload';
import { useM, fmt } from '@/i18n';
import { APP, IDENTITY, SUPPORT, waLink } from '@/content/jet';
import Words from '../Words';
import { track } from '@/lib/analytics';

export default function Help() {
  const m = useM();
  const ch = [
    { k: 'app', href: APP.android, v: 'Go JET' },
    { k: 'whatsapp', href: waLink(), v: SUPPORT.whatsappLabel },
    { k: 'email', href: `mailto:${SUPPORT.email}`, v: SUPPORT.email },
    { k: 'telegram', href: SUPPORT.telegram, v: SUPPORT.telegramLabel },
    { k: 'center', href: guideHref(SUPPORT.help), v: 'jetshr.com.br/ajuda' },
  ] as const;
  return (
    <section id="ajuda" className="gj-section gj-help" data-tone="light" aria-labelledby="ajuda-title">
      <header className="gj-section__head">
        <h2 id="ajuda-title" data-focus-target tabIndex={-1}><Words>{m.help.t1}</Words> <em><Words offset={2}>{m.help.t2}</Words></em></h2>
        <p className="gj-lede">{m.help.lede}</p>
      </header>
      <ul className="gj-channels">
        {ch.map((c) => (
          <li key={c.k}>{c.k==='app'?<AppDownloadLink className="gj-card"><span>{m.help.channels[c.k]}</span><strong>{c.v}</strong></AppDownloadLink>:<a className="gj-card" href={c.href} {...(c.k === 'email' ? {} : { target: '_blank', rel: 'noopener noreferrer' })} onClick={() => track('support_click', { from: 'help', channel: c.k })}>
            <span>{m.help.channels[c.k]}</span><strong>{c.v}</strong>
          </a>}</li>
        ))}
      </ul>
      <div className="gj-faq">
        {m.help.faq.map((f, i) => (
          <details key={i} name="gj-faq"><summary>{f.q}</summary><p>{f.a}</p></details>
        ))}
      </div>
      <p className="gj-fine gj-help__company">{fmt(m.help.company, { cnpj: IDENTITY.cnpj })}</p>
    </section>
  );
}
