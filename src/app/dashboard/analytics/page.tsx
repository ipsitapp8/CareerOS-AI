'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import DashboardShell from '../../../components/layout/DashboardShell';
import AnalyticsDashboard from '../../../components/tracker/AnalyticsDashboard';

export default function AnalyticsPage() {
  const { data: session, status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === 'unauthenticated') router.push('/login');
  }, [status, router]);

  if (status === 'loading' || !session) return null;

  return (
    <DashboardShell title="Analytics">
      <AnalyticsDashboard />
    </DashboardShell>
  );
}
