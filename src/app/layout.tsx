import type { Metadata, Viewport } from 'next';
import '@/styles/base.css';
import '@/styles/header.css';
import '@/styles/sections.css';
import '@/styles/finale.css';
import '@/styles/cities.css';
import '@/styles/institutional.css';
import { PREFS_BOOT } from '@/i18n/boot';
import pt from '@/i18n/messages/pt';
import '@fontsource-variable/inter';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
  title: pt.meta.title,
  description: pt.meta.description,
  openGraph: { title: pt.meta.title, description: pt.meta.description, images: ['/media/hero-poster.webp'], locale: 'pt_BR', type: 'website' },
  robots: { index: false, follow: false }, // conceito em preview: não indexar até aprovação
  icons: { icon: '/favicon.svg' },
};
export const viewport: Viewport = { themeColor: '#071c36', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" data-motion="cinematic" data-theme="light" data-lang="pt" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREFS_BOOT }} />
        <link rel="preload" as="image" href="/media/hero-poster.webp" fetchPriority="high" />
      </head>
      <body>{children}</body>
    </html>
  );
}
