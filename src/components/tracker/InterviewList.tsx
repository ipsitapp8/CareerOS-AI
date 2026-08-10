'use client';

import React, { useState } from 'react';
import { Plus, Pencil, Trash2, Users } from 'lucide-react';
import Button from '../ui/Button';
import EmptyState from '../ui/EmptyState';
import ErrorBanner from '../ui/ErrorBanner';
import InterviewModal from './InterviewModal';
import { useApiResource } from '@/hooks/useApiResource';
import { useUndoableDelete } from '@/hooks/useUndoableDelete';
import styles from './InterviewList.module.css';

export interface InterviewItem {
  id: string;
  applicationId: string;
  roundName: string;
  scheduledAt: string;
  interviewerNames: string[] | null;
  notes: string | null;
  status: 'scheduled' | 'completed' | 'cancelled';
  createdAt: string;
  updatedAt: string;
  application: {
    jobTitle: string;
    company: { id: string; name: string };
  };
}

type StatusFilter = 'all' | 'scheduled' | 'completed' | 'cancelled';

const EMPTY_INTERVIEWS: InterviewItem[] = [];

export default function InterviewList() {
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedInterview, setSelectedInterview] = useState<InterviewItem | undefined>(undefined);

  const {
    data: interviews,
    setData: setInterviews,
    loading,
    error,
    refresh: fetchInterviews,
  } = useApiResource<InterviewItem[]>(
    '/api/v1/interviews',
    (payload) => (payload as { interviews?: InterviewItem[] }).interviews ?? [],
    EMPTY_INTERVIEWS
  );

  const filteredInterviews = interviews.filter((i) =>
    filter === 'all' ? true : i.status === filter
  );

  const deleteInterview = useUndoableDelete<InterviewItem>({
    url: (interview) => `/api/v1/interviews/${interview.id}`,
    onRemove: (interview) =>
      setInterviews((current) => current.filter((i) => i.id !== interview.id)),
    onRestore: (interview) => setInterviews((current) => [interview, ...current]),
    describe: (interview) => `Deleted "${interview.roundName}"`,
  });

  const handleEdit = (interview: InterviewItem) => {
    setSelectedInterview(interview);
    setIsModalOpen(true);
  };

  const handleCreate = () => {
    setSelectedInterview(undefined);
    setIsModalOpen(true);
  };

  const handleSave = () => {
    fetchInterviews(); // Refetch after save
  };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return {
      month: d.toLocaleDateString('en-US', { month: 'short' }),
      day: d.getDate(),
      time: d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
    };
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
      <ErrorBanner message={error} onRetry={fetchInterviews} />

      <div className={styles.toolbar}>
        <div className={styles.filterGroup}>
          {(['all', 'scheduled', 'completed', 'cancelled'] as StatusFilter[]).map((s) => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={`${styles.filterBtn} ${filter === s ? styles.activeFilter : ''}`}
            >
              {s === 'all' ? 'All' : s.charAt(0).toUpperCase() + s.slice(1)}
            </button>
          ))}
        </div>

        <Button variant="primary" size="sm" onClick={handleCreate}>
          <Plus size={16} style={{ marginRight: '6px' }} />
          Schedule Interview
        </Button>
      </div>

      {filteredInterviews.length === 0 ? (
        <EmptyState
          title={filter === 'all' ? 'No interviews yet' : `No ${filter} interviews`}
          description="Schedule interview rounds by clicking the button above."
        />
      ) : (
        <div className={styles.list}>
          {filteredInterviews.map((interview) => {
            const dt = formatDate(interview.scheduledAt);
            return (
              <div key={interview.id} className={styles.card}>
                <div className={styles.cardLeft}>
                  <div className={styles.dateBlock}>
                    <span className={styles.dateMonth}>{dt.month}</span>
                    <span className={styles.dateDay}>{dt.day}</span>
                    <span className={styles.dateTime}>{dt.time}</span>
                  </div>

                  <div className={styles.info}>
                    <span className={styles.roundName}>{interview.roundName}</span>
                    <span className={styles.appInfo}>
                      {interview.application.jobTitle} at {interview.application.company.name}
                    </span>
                    {interview.interviewerNames && interview.interviewerNames.length > 0 && (
                      <span className={styles.interviewers}>
                        <Users size={11} style={{ marginRight: '4px', verticalAlign: 'middle' }} />
                        {interview.interviewerNames.join(', ')}
                      </span>
                    )}
                  </div>
                </div>

                <div className={styles.cardRight}>
                  <span className={`${styles.statusBadge} ${styles[interview.status]}`}>
                    {interview.status}
                  </span>
                  <div className={styles.actions}>
                    <button className={styles.actionBtn} onClick={() => handleEdit(interview)} aria-label="Edit interview">
                      <Pencil size={14} />
                    </button>
                    <button className={`${styles.actionBtn} ${styles.deleteBtn}`} onClick={() => deleteInterview(interview)} aria-label="Delete interview">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {isModalOpen && (
        <InterviewModal
          // Remounts the form when a different interview is opened, so its fields re-seed
          // from props instead of needing a prop-to-state sync effect.
          key={selectedInterview?.id ?? 'new'}
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onSave={handleSave}
          interview={selectedInterview}
        />
      )}
    </div>
  );
}
