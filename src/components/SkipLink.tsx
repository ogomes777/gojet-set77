'use client';
import { useM } from '@/i18n';
import { navigate } from './navigation';
export default function SkipLink() { const m = useM(); return <a className="skip-link" href="#produto" onClick={e => { e.preventDefault(); navigate("#produto"); }}>{m.meta.skip}</a>; }
