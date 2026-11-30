import { Suspense } from 'react';
import type { Metadata } from 'next';
import { JourneyPage } from '@/games/Journey';

export const metadata: Metadata = { title: 'Journey' };

export default function Page() {
  return (
    <Suspense>
      <JourneyPage />
    </Suspense>
  );
}
