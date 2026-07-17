'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import DashboardShell from '../../../../components/layout/DashboardShell';
import ResumeEditor from '../../../../components/tracker/ResumeEditor';

export default function ResumeEditorPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const params = useParams();
  const [id, setId] = useState<string | null>(null);

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/login');
    }
  }, [status, router]);

  useEffect(() => {
    if (params?.id) {
      setId(params.id as string);
    }
  }, [params]);

  if (status === 'loading' || !session || !id) return null;

  return (
    <DashboardShell title="Resume Builder">
      <ResumeEditor resumeId={id} />
    </DashboardShell>
  );
}
