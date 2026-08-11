'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import DashboardShell from '../../components/layout/DashboardShell';
import KanbanBoard from '../../components/tracker/KanbanBoard';
import MomentumCard from '../../components/tracker/MomentumCard';
import styles from './dashboardPlaceholder.module.css';

export default function DashboardPage() {
  const { data: session, status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/login');
    }
  }, [status, router]);

  if (status === 'loading') {
    return (
      <div className={styles.loaderContainer}>
        <div className={styles.spinner} />
      </div>
    );
  }

  if (!session) {
    return null;
  }

  return (
    <DashboardShell title="Job Application Tracker">
      <div className={styles.dashboardStack}>
        <MomentumCard />
        <KanbanBoard />
      </div>
    </DashboardShell>
  );
}
