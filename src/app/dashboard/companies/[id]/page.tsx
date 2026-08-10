'use client';

import React, { useState, useEffect, use } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import { ArrowLeft, ExternalLink, Globe, Pencil, Check, X } from 'lucide-react';
import DashboardShell from '../../../../components/layout/DashboardShell';
import CompanyNotes from '../../../../components/tracker/CompanyNotes';
import ContactList, { Contact } from '../../../../components/tracker/ContactList';
import Button from '../../../../components/ui/Button';
import Input from '../../../../components/ui/Input';
import ErrorBanner from '../../../../components/ui/ErrorBanner';
import { useApiResource } from '@/hooks/useApiResource';
import { Application, PIPELINE_STAGES } from '../../../../types';
import styles from './CompanyWorkspace.module.css';

interface CompanyDetail {
  id: string;
  name: string;
  website: string | null;
  notes: string | null;
  contacts: Contact[];
  applications: Application[];
}

export default function CompanyWorkspacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const router = useRouter();
  const { data: session, status } = useSession();
  const resolvedParams = use(params);
  const companyId = resolvedParams.id;

  // Stays null until the session is known, which keeps the hook idle rather than firing a
  // request that would only 401.
  const {
    data: company,
    setData: setCompany,
    loading,
    error,
    refresh: fetchCompanyDetails,
  } = useApiResource<CompanyDetail | null>(
    status === 'authenticated' ? `/api/v1/companies/${companyId}` : null,
    (payload) => (payload as { company?: CompanyDetail }).company ?? null,
    null
  );

  // Website edit states
  const [isEditingWebsite, setIsEditingWebsite] = useState(false);
  const [website, setWebsite] = useState('');
  const [websiteSaveLoading, setWebsiteSaveLoading] = useState(false);

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/login');
    }
  }, [status, router]);

  const startEditingWebsite = () => {
    setWebsite(company?.website ?? '');
    setIsEditingWebsite(true);
  };

  const handleSaveWebsite = async () => {
    let formattedUrl = website.trim();
    if (formattedUrl && !/^https?:\/\//i.test(formattedUrl)) {
      formattedUrl = `https://${formattedUrl}`;
    }

    setWebsiteSaveLoading(true);
    try {
      const res = await fetch(`/api/v1/companies/${companyId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ website: formattedUrl || null }),
      });

      if (res.ok) {
        const data = await res.json();
        setCompany((current) =>
          current ? { ...current, website: data.company.website } : current
        );
        setIsEditingWebsite(false);
      }
    } catch (err) {
      console.error('Save website error:', err);
    } finally {
      setWebsiteSaveLoading(false);
    }
  };

  if (status === 'loading' || loading) {
    return (
      <DashboardShell title="Company Workspace">
        <div className={styles.loaderContainer}>
          <div className={styles.spinner} />
        </div>
      </DashboardShell>
    );
  }

  if (!session) return null;

  if (!company) {
    return (
      <DashboardShell title="Company Workspace">
        <div className={styles.container}>
          <Link href="/dashboard" className={styles.backBtn}>
            <ArrowLeft size={14} />
            Back to Tracker
          </Link>
          <ErrorBanner
            message={error ?? 'This company could not be found.'}
            onRetry={fetchCompanyDetails}
          />
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell>
      <div className={styles.container}>
        <Link href="/dashboard" className={styles.backBtn}>
          <ArrowLeft size={14} />
          Back to Tracker
        </Link>

        <ErrorBanner message={error} onRetry={fetchCompanyDetails} />

        <header className={styles.header}>
          <div className={styles.headerLeft}>
            <h1 className={styles.title}>{company.name}</h1>
            
            {!isEditingWebsite ? (
              <div className={styles.websiteWrapper}>
                {company.website ? (
                  <a href={company.website} target="_blank" rel="noopener noreferrer" className={styles.websiteLink}>
                    <Globe size={14} />
                    <span>{company.website.replace(/^https?:\/\/(www\.)?/i, '')}</span>
                    <ExternalLink size={12} />
                  </a>
                ) : (
                  <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)' }}>
                    No website recorded
                  </span>
                )}
                <button onClick={startEditingWebsite} className={styles.editWebsiteBtn}>
                  <Pencil size={11} />
                  <span>Edit</span>
                </button>
              </div>
            ) : (
              <div className={styles.websiteInputWrapper}>
                <Input
                  type="text"
                  placeholder="e.g. stripe.com"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  disabled={websiteSaveLoading}
                  style={{ height: '30px', fontSize: 'var(--font-size-xs)' }}
                />
                <Button size="sm" onClick={handleSaveWebsite} loading={websiteSaveLoading} style={{ height: '30px', padding: '0 8px' }}>
                  <Check size={12} />
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setIsEditingWebsite(false)} disabled={websiteSaveLoading} style={{ height: '30px', padding: '0 8px' }}>
                  <X size={12} />
                </Button>
              </div>
            )}
          </div>
        </header>

        <div className={styles.workspaceGrid}>
          {/* Notes column */}
          <div className={styles.mainCol}>
            <CompanyNotes companyId={company.id} initialNotes={company.notes || ''} />
          </div>

          {/* Sidebar column */}
          <div className={styles.sideCol}>
            {/* Contacts widget */}
            <div className={styles.sectionCard}>
              <div className={styles.sectionTitle}>
                <span>Networking Contacts</span>
              </div>
              <ContactList companyId={company.id} initialContacts={company.contacts} />
            </div>

            {/* Application history card stack */}
            <div className={styles.sectionCard}>
              <div className={styles.sectionTitle}>
                <span>Application History</span>
              </div>
              <div className={styles.historyList}>
                {company.applications.map((app) => {
                  const stageConfig = PIPELINE_STAGES.find((s) => s.key === app.stage);
                  return (
                    <div key={app.id} className={styles.historyCard}>
                      <div className={styles.historyInfo}>
                        <span className={styles.historyTitle}>{app.jobTitle}</span>
                        <span className={styles.historyDate}>
                          Added {new Date(app.createdAt).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
                        </span>
                      </div>
                      <span className={styles.stageBadge} style={{ color: stageConfig?.color, borderColor: stageConfig?.color }}>
                        {stageConfig?.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
