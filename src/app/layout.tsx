import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import '@/styles/base.css';
import '@/styles/header.css';
import '@/styles/sections.css';
import '@/styles/finale.css';
import '@/styles/previews.css';
import '@/styles/cities.css';
import '@/styles/first-ride.css';
import { PREFS_BOOT } from '@/i18n/boot';
import pt from '@/i18n/messages/pt';

const bodoni = localFont({
  src: [
    { path: './fonts/BodoniModa-Variable.woff2', style: 'normal', weight: '400 900' },
    { path: './fonts/BodoniModa-Variable-Italic.woff2', style: 'italic', weight: '400 900' },
  ],
  variable: '--font-bodoni', display: 'swap', preload: false, fallback: ['Georgia', 'Times New Roman', 'serif'],
});
const manrope = localFont({
  src: [
    { path: './fonts/Manrope-Variable.woff2', weight: '200 800' },
    { path: './fonts/Manrope-Variable-Ext.woff2', weight: '200 800' },
  ],
  variable: '--font-manrope', display: 'swap', fallback: ['Helvetica Neue', 'Arial', 'sans-serif'],
});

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
    <html lang="pt-BR" className={`${bodoni.variable} ${manrope.variable}`} data-motion="cinematic" data-theme="light" data-lang="pt" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREFS_BOOT }} />
        <link rel="preload" as="image" href="/media/hero-poster.webp" fetchPriority="high" />
      </head>
      <body>{children}</body>
    </html>
  );
}
