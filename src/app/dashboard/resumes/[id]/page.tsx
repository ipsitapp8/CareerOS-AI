'use client';

import React, { useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import DashboardShell from '../../../../components/layout/DashboardShell';
import ResumeEditor from '../../../../components/tracker/ResumeEditor';

export default function ResumeEditorPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = params?.id;

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/login');
    }
  }, [status, router]);

  if (status === 'loading' || !session || !id) return null;

  return (
    <DashboardShell title="Resume Builder">
      <ResumeEditor resumeId={id} />
    </DashboardShell>
  );
}
