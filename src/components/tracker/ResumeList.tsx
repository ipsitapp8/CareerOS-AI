'use client';

import React, { useState, useEffect } from 'react';
import { Plus, Edit2, Copy, Trash2, FileText, CheckCircle } from 'lucide-react';
import Button from '../ui/Button';
import EmptyState from '../ui/EmptyState';
import { useRouter } from 'next/navigation';
import styles from './ResumeList.module.css';

export interface ResumeItem {
  id: string;
  title: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export default function ResumeList() {
  const [resumesList, setResumesList] = useState<ResumeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const fetchResumes = async () => {
    try {
      const res = await fetch('/api/v1/resumes');
      const data = await res.json();
      if (res.ok) setResumesList(data.resumes || []);
    } catch (err) {
      console.error('Failed to fetch resumes:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchResumes();
  }, []);

  const handleCreate = async () => {
    const title = prompt('Enter resume draft title:', 'My Resume Draft');
    if (!title?.trim()) return;

    try {
      const res = await fetch('/api/v1/resumes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
      });
      const data = await res.json();
      if (res.ok) {
        // Redirect to editor
        router.push(`/dashboard/resumes/${data.resume.id}`);
      } else {
        alert(data.error?.message || 'Failed to create resume draft');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDuplicate = async (id: string) => {
    try {
      const res = await fetch(`/api/v1/resumes/${id}/duplicate`, {
        method: 'POST',
      });
      if (res.ok) {
        fetchResumes();
      } else {
        alert('Failed to duplicate resume');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this resume?')) return;

    try {
      const res = await fetch(`/api/v1/resumes/${id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setResumesList(resumesList.filter((r) => r.id !== id));
      } else {
        alert('Failed to delete resume');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleToggleActive = async (id: string, currentActive: boolean) => {
    if (currentActive) return; // cannot de-activate the only active resume manually this way

    try {
      const res = await fetch(`/api/v1/resumes/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: true }),
      });
      if (res.ok) {
        fetchResumes();
      } else {
        alert('Failed to set active resume');
      }
    } catch (err) {
      console.error(err);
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
                    onClick={() => handleDelete(r.id)}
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
