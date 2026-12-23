import type { Metadata, Viewport } from 'next';
import { Archivo, B612_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import './globals.css';

const form = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--font-form', display: 'swap' });
const boxes = B612_Mono({ subsets: ['latin'], weight: '400', variable: '--font-boxes', display: 'swap' });

export const metadata: Metadata = {
  title: 'IQ Gen: interview questions, marked like an exam',
  description: 'Writes interview questions for a job, then tests them on simulated candidates, some of whom are bluffing.',
};
export const viewport: Viewport = { themeColor: '#f2f6f6', colorScheme: 'light' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${form.variable} ${boxes.variable}`}>
      <body>{children}</body>
    </html>
  );
}
