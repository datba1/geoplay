import { Suspense } from 'react';
import type { Metadata } from 'next';
import { LongestNightPage } from '@/games/EventGames';

export const metadata: Metadata = { title: 'Longest Night' };

export default function Page() {
  return (
    <Suspense>
      <LongestNightPage />
    </Suspense>
  );
}
