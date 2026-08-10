'use client';

import React from 'react';
import { SessionProvider } from 'next-auth/react';
import { ToastProvider } from '@/components/ui/ToastProvider';
import { DialogProvider } from '@/components/ui/DialogProvider';

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      {/* Dialogs sit inside toasts so a confirm can raise a toast on its outcome. */}
      <ToastProvider>
        <DialogProvider>{children}</DialogProvider>
      </ToastProvider>
    </SessionProvider>
  );
}
