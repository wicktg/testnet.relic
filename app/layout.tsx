import type { Metadata, Viewport } from 'next';
import { JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { ServiceWorkerRegistrar } from '@/components/ServiceWorkerRegistrar';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
});

export const metadata: Metadata = {
  metadataBase: new URL('https://userelic.xyz'),
  title: 'Relic | Offline Solana Payments',
  description:
    'Send and receive SOL even without internet. Lock SOL in a durable nonce vault, sign offline Relics, and settle on Solana.',
  applicationName: 'Relic',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    url: 'https://userelic.xyz',
    siteName: 'Relic',
    title: 'Relic | Offline Solana Payments',
    description:
      'Send and receive SOL even without internet. Lock SOL in a durable nonce vault, sign offline Relics, and settle on Solana.',
    images: [
      {
        url: '/images/og-relic.jpg',
        width: 1408,
        height: 768,
        alt: 'Relic Offline SOL Payments',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Relic | Offline Solana Payments',
    description:
      'Send and receive SOL even without internet. Lock SOL in a durable nonce vault, sign offline Relics, and settle on Solana.',
    images: ['/images/og-relic.jpg'],
  },
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/icon.svg',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#14100e',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen bg-[#faf8f5] text-[#1c1714] antialiased">
        <ServiceWorkerRegistrar />
        {children}
      </body>
    </html>
  );
}
