import { Suspense } from 'react';
import type { Metadata } from 'next';
import { FrostedFlagsPage } from '@/games/EventGames';

export const metadata: Metadata = { title: 'Frosted Flags' };

export default function Page() {
  return (
    <Suspense>
      <FrostedFlagsPage />
    </Suspense>
  );
}
