import { Suspense } from 'react';
import type { Metadata } from 'next';
import { HelloPage } from '@/games/Hello';

export const metadata: Metadata = { title: 'Hello' };

export default function Page() {
  return (
    <Suspense>
      <HelloPage />
    </Suspense>
  );
}
