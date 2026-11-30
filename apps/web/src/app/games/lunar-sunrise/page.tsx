import { Suspense } from 'react';
import type { Metadata } from 'next';
import { FirstSunrisePage } from '@/games/EventGames';

export const metadata: Metadata = { title: 'First Sunrise' };

export default function Page() {
  return (
    <Suspense>
      <FirstSunrisePage />
    </Suspense>
  );
}
