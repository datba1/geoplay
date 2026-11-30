import { Suspense } from 'react';
import type { Metadata } from 'next';
import { LanternCapitalsPage } from '@/games/EventGames';

export const metadata: Metadata = { title: 'Lantern Capitals' };

export default function Page() {
  return (
    <Suspense>
      <LanternCapitalsPage />
    </Suspense>
  );
}
