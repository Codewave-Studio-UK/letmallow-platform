import type { Metadata } from 'next';
import { version } from '../package.json';
import { appIconLinks } from '../public/market/icons.mjs';

export const metadata: Metadata = {
  title: 'LetMallow · Rental marketplace demo',
  description: 'Explore a fictional rental marketplace for England and Wales, including islands.',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
  other: { 'letmallow-version': version },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB">
      <head>
        {/* eslint-disable-next-line @next/next/no-sync-scripts -- Claim demo history before the framework router starts. */}
        <script src="/market/history.js" />
        {appIconLinks.map(link => <link key={link.href} {...link} />)}
        {/* eslint-disable-next-line @next/next/no-css-tags -- Both hosts serve this shared stylesheet. */}
        <link rel="stylesheet" href="/market/style.css" />
        <link rel="preload" as="font" href="/market/fonts/dm-sans.woff2" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body>
        {children}
        <script type="module" src="/market/app.mjs" defer />
      </body>
    </html>
  );
}
