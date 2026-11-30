import { Suspense } from 'react';
import type { Metadata } from 'next';
import { MidnightRacePage } from '@/games/EventGames';

export const metadata: Metadata = { title: 'Midnight Race' };

export default function Page() {
  return (
    <Suspense>
      <MidnightRacePage />
    </Suspense>
  );
}
