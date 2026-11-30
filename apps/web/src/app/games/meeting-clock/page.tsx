import { Suspense } from 'react';
import type { Metadata } from 'next';
import { MeetingClockPage } from '@/games/MeetingClock';

export const metadata: Metadata = { title: 'World Meeting Clock' };

export default function Page() {
  return (
    <Suspense>
      <MeetingClockPage />
    </Suspense>
  );
}
