import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { ObservabilityBootstrap } from '../components/observability-bootstrap';

export const metadata: Metadata = {
  title: 'Prep404 | Admin Studio',
  description: 'Prep404 content, exam operations, and learning insights',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&family=Noto+Sans+Bengali:wght@400;600&display=swap" />
      </head>
      <body><ObservabilityBootstrap />{children}</body>
    </html>
  );
}
