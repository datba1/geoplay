'use client';
import type { ReactNode } from 'react';
import { I18nProvider } from '@/lib/i18n';
import { ProgressProvider } from '@/lib/progress';
import { SettingsProvider } from '@/lib/settings';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <I18nProvider>
      <SettingsProvider>
        <ProgressProvider>{children}</ProgressProvider>
      </SettingsProvider>
    </I18nProvider>
  );
}
