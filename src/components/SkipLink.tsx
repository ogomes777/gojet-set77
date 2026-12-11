'use client';
import { useM } from '@/i18n';
export default function SkipLink() { const m = useM(); return <a className="skip-link" href="#produto">{m.meta.skip}</a>; }
