import {
  Bricolage_Grotesque,
  IBM_Plex_Mono,
  IBM_Plex_Sans,
} from 'next/font/google';
import type { ReactNode } from 'react';

const masterDisplay = Bricolage_Grotesque({
  subsets: ['latin'],
  variable: '--font-master-display',
});

const masterBody = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-master-body',
});

const masterMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-master-mono',
});

export default function MasterDataLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div
      className={`${masterDisplay.variable} ${masterBody.variable} ${masterMono.variable} master-ledger-root`}
    >
      {children}
    </div>
  );
}
