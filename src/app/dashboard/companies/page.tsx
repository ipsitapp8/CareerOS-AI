'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import { Building2, ChevronRight } from 'lucide-react';
import DashboardShell from '../../../components/layout/DashboardShell';
import EmptyState from '../../../components/ui/EmptyState';

interface CompanyListItem {
  id: string;
  name: string;
  website: string | null;
  createdAt: string;
}

export default function CompaniesListPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [companies, setCompanies] = useState<CompanyListItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (status === 'unauthenticated') router.push('/login');
    if (status === 'authenticated') {
      fetch('/api/v1/companies')
        .then((r) => r.json())
        .then((d) => setCompanies(d.companies || []))
        .catch(console.error)
        .finally(() => setLoading(false));
    }
  }, [status, router]);

  if (status === 'loading' || !session) return null;

  return (
    <DashboardShell title="Company Workspaces">
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '48px' }}>
          <div style={{ width: 28, height: 28, border: '2px solid var(--border-primary)', borderTopColor: 'var(--text-accent)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
        </div>
      ) : companies.length === 0 ? (
        <EmptyState
          title="No companies yet"
          description="Companies are created automatically when you add a job application."
          icon={<Building2 size={32} />}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-sm)' }}>
          {companies.map((c) => (
            <Link
              key={c.id}
              href={`/dashboard/companies/${c.id}`}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: 'var(--spacing-md) var(--spacing-lg)',
                backgroundColor: 'var(--bg-secondary)',
                border: '1px solid var(--border-primary)',
                borderRadius: 'var(--radius-lg)',
                textDecoration: 'none',
                transition: 'border-color 0.15s ease',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-md)' }}>
                <div style={{
                  width: 36, height: 36, borderRadius: 'var(--radius-md)',
                  backgroundColor: 'var(--bg-tertiary)', display: 'flex',
                  alignItems: 'center', justifyContent: 'center',
                  color: 'var(--text-accent)', fontWeight: 700, fontSize: 'var(--font-size-sm)',
                }}>
                  {c.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <div style={{ fontSize: 'var(--font-size-sm)', fontWeight: 600, color: 'var(--text-primary)' }}>
                    {c.name}
                  </div>
                  {c.website && (
                    <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)' }}>
                      {c.website.replace(/^https?:\/\/(www\.)?/i, '')}
                    </div>
                  )}
                </div>
              </div>
              <ChevronRight size={16} style={{ color: 'var(--text-muted)' }} />
            </Link>
          ))}
        </div>
      )}
    </DashboardShell>
  );
}
