'use client';

import React from 'react';
import { Plus, Edit2, Copy, Trash2, FileText } from 'lucide-react';
import Button from '../ui/Button';
import EmptyState from '../ui/EmptyState';
import ErrorBanner from '../ui/ErrorBanner';
import { useRouter } from 'next/navigation';
import { useApiResource } from '@/hooks/useApiResource';
import { useUndoableDelete } from '@/hooks/useUndoableDelete';
import { useToast } from '../ui/ToastProvider';
import { useDialog } from '../ui/DialogProvider';
import styles from './ResumeList.module.css';

export interface ResumeItem {
  id: string;
  title: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

const EMPTY_RESUMES: ResumeItem[] = [];

export default function ResumeList() {
  const router = useRouter();
  const { toast } = useToast();
  const { prompt } = useDialog();
  const {
    data: resumesList,
    setData: setResumesList,
    loading,
    error,
    refresh: fetchResumes,
  } = useApiResource<ResumeItem[]>(
    '/api/v1/resumes',
    (payload) => (payload as { resumes?: ResumeItem[] }).resumes ?? [],
    EMPTY_RESUMES
  );

  const handleCreate = async () => {
    const title = await prompt({
      title: 'New resume draft',
      label: 'Title',
      defaultValue: 'My Resume Draft',
      placeholder: 'e.g. Senior Engineer — 2026',
      confirmLabel: 'Create draft',
      validate: (value) => (value ? null : 'Give the draft a title'),
    });
    if (title === null) return;

    try {
      const res = await fetch('/api/v1/resumes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
      });
      const data = await res.json();
      if (res.ok) {
        router.push(`/dashboard/resumes/${data.resume.id}`);
      } else {
        toast({
          variant: 'error',
          title: 'Could not create the draft',
          description: data.error?.message,
        });
      }
    } catch {
      toast({ variant: 'error', title: 'Network error', description: 'Please try again.' });
    }
  };

  const handleDuplicate = async (id: string) => {
    try {
      const res = await fetch(`/api/v1/resumes/${id}/duplicate`, { method: 'POST' });
      if (res.ok) {
        toast({ variant: 'success', title: 'Draft duplicated' });
        fetchResumes();
      } else {
        toast({ variant: 'error', title: 'Could not duplicate the draft' });
      }
    } catch {
      toast({ variant: 'error', title: 'Network error', description: 'Please try again.' });
    }
  };

  const deleteResume = useUndoableDelete<ResumeItem>({
    url: (resume) => `/api/v1/resumes/${resume.id}`,
    onRemove: (resume) => setResumesList((current) => current.filter((r) => r.id !== resume.id)),
    onRestore: (resume) =>
      setResumesList((current) =>
        [...current, resume].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        )
      ),
    describe: (resume) => `Deleted "${resume.title}"`,
  });

  const handleToggleActive = async (id: string, currentActive: boolean) => {
    if (currentActive) return; // cannot de-activate the only active resume manually this way

    try {
      const res = await fetch(`/api/v1/resumes/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: true }),
      });
      if (res.ok) {
        toast({ variant: 'success', title: 'Active resume updated' });
        fetchResumes();
      } else {
        toast({ variant: 'error', title: 'Could not set the active resume' });
      }
    } catch {
      toast({ variant: 'error', title: 'Network error', description: 'Please try again.' });
    }
  };

  if (loading) {
    return (
      <div className={styles.container}>
        <div style={{ display: 'flex', justifyContent: 'center', padding: 'var(--spacing-xl)' }}>
          <div style={{ width: 28, height: 28, border: '2px solid var(--border-primary)', borderTopColor: 'var(--text-accent)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
        </div>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <ErrorBanner message={error} onRetry={fetchResumes} />

      <div className={styles.toolbar}>
        <div />
        <Button variant="primary" size="sm" onClick={handleCreate}>
          <Plus size={16} style={{ marginRight: '6px' }} />
          New Resume Draft
        </Button>
      </div>

      {resumesList.length === 0 ? (
        <EmptyState
          title="No resumes yet"
          description="Create your first resume draft or copy/paste existing Markdown to start analyzing it."
          icon={<FileText size={32} />}
        />
      ) : (
        <div className={styles.grid}>
          {resumesList.map((r) => (
            <div key={r.id} className={`${styles.card} ${r.isActive ? styles.activeCard : ''}`}>
              <div className={styles.cardHeader}>
                <span className={styles.title}>{r.title}</span>
                {r.isActive && <span className={styles.activeBadge}>Active</span>}
              </div>

              <div className={styles.meta}>
                <span>Created: {new Date(r.createdAt).toLocaleDateString()}</span>
                <span>Updated: {new Date(r.updatedAt).toLocaleDateString()}</span>
              </div>

              <div className={styles.footer}>
                <button
                  className={styles.activeToggleBtn}
                  onClick={() => handleToggleActive(r.id, r.isActive)}
                  style={{ color: r.isActive ? 'var(--text-accent)' : 'var(--text-muted)' }}
                >
                  {r.isActive ? 'Active Resume' : 'Set Active'}
                </button>

                <div className={styles.actions}>
                  <button
                    className={styles.actionBtn}
                    onClick={() => router.push(`/dashboard/resumes/${r.id}`)}
                    title="Edit Resume"
                  >
                    <Edit2 size={14} />
                  </button>
                  <button
                    className={styles.actionBtn}
                    onClick={() => handleDuplicate(r.id)}
                    title="Duplicate Draft"
                  >
                    <Copy size={14} />
                  </button>
                  <button
                    className={`${styles.actionBtn} ${styles.deleteBtn}`}
                    onClick={() => deleteResume(r)}
                    title="Delete Draft"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
