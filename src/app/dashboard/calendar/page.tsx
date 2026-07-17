'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import DashboardShell from '../../../components/layout/DashboardShell';
import CalendarView from '../../../components/tracker/CalendarView';

export default function CalendarPage() {
  const { data: session, status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === 'unauthenticated') router.push('/login');
  }, [status, router]);

  if (status === 'loading' || !session) return null;

  return (
    <DashboardShell title="Calendar">
      <CalendarView />
    </DashboardShell>
  );
}
