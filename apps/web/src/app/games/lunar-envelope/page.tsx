import { Suspense } from 'react';
import type { Metadata } from 'next';
import { RedEnvelopesPage } from '@/games/EventGames';

export const metadata: Metadata = { title: 'Red Envelopes' };

export default function Page() {
  return (
    <Suspense>
      <RedEnvelopesPage />
    </Suspense>
  );
}
