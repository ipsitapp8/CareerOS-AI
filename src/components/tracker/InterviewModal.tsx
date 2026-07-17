'use client';

import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { Application } from '../../types';
import { InterviewItem } from './InterviewList';
import Button from '../ui/Button';
import Input from '../ui/Input';
import styles from '../tracker/ApplicationModal.module.css'; // reuse modal styling

interface InterviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: () => void;
  interview?: InterviewItem;
}

export default function InterviewModal({
  isOpen,
  onClose,
  onSave,
  interview,
}: InterviewModalProps) {
  const isEdit = !!interview;

  const [applicationId, setApplicationId] = useState('');
  const [roundName, setRoundName] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [interviewerNames, setInterviewerNames] = useState('');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<'scheduled' | 'completed' | 'cancelled'>('scheduled');
  const [applications, setApplications] = useState<Application[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Fetch applications for the dropdown
  useEffect(() => {
    fetch('/api/v1/applications')
      .then((r) => r.json())
      .then((d) => setApplications(d.applications || []))
      .catch(console.error);
  }, []);

  // Pre-populate if editing
  useEffect(() => {
    if (interview) {
      setApplicationId(interview.applicationId);
      setRoundName(interview.roundName);
      // Convert ISO to datetime-local format
      const dt = new Date(interview.scheduledAt);
      const local = new Date(dt.getTime() - dt.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16);
      setScheduledAt(local);
      setInterviewerNames(interview.interviewerNames?.join(', ') || '');
      setNotes(interview.notes || '');
      setStatus(interview.status);
    } else {
      setApplicationId('');
      setRoundName('');
      setScheduledAt('');
      setInterviewerNames('');
      setNotes('');
      setStatus('scheduled');
    }
  }, [interview]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roundName || !scheduledAt || (!isEdit && !applicationId)) {
      setError('Round name, date/time, and application are required.');
      return;
    }

    setLoading(true);
    setError('');

    const parsedNames = interviewerNames
      .split(',')
      .map((n) => n.trim())
      .filter(Boolean);

    const payload = isEdit
      ? {
          roundName,
          scheduledAt: new Date(scheduledAt).toISOString(),
          interviewerNames: parsedNames,
          notes: notes || null,
          status,
        }
      : {
          applicationId,
          roundName,
          scheduledAt: new Date(scheduledAt).toISOString(),
          interviewerNames: parsedNames,
          notes: notes || null,
        };

    try {
      const url = isEdit ? `/api/v1/interviews/${interview.id}` : '/api/v1/interviews';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (res.ok) {
        onSave();
        onClose();
      } else {
        setError(data.error?.message || 'Failed to save interview');
      }
    } catch (err) {
      console.error('Save interview error:', err);
      setError('A connection error occurred.');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className={styles.backdrop} onClick={onClose} role="dialog" aria-modal="true">
      <div className={styles.dialog} onClick={(e) => e.stopPropagation()}>
        <header className={styles.header}>
          <h2 className={styles.title}>
            {isEdit ? 'Edit Interview' : 'Schedule Interview'}
          </h2>
          <button className={styles.closeBtn} onClick={onClose} aria-label="Close dialog">
            <X size={18} />
          </button>
        </header>

        <form onSubmit={handleSubmit}>
          <div className={styles.body}>
            {error && (
              <div style={{ color: 'var(--status-error)', fontSize: 'var(--font-size-xs)' }}>
                {error}
              </div>
            )}

            {!isEdit && (
              <div className={styles.selectGroup}>
                <label className={styles.selectLabel}>Application *</label>
                <select
                  value={applicationId}
                  onChange={(e) => setApplicationId(e.target.value)}
                  className={styles.select}
                  disabled={loading}
                  required
                >
                  <option value="">Select an application...</option>
                  {applications.map((app) => (
                    <option key={app.id} value={app.id}>
                      {app.jobTitle} — {app.company.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <Input
              label="Round Name *"
              type="text"
              placeholder="e.g. Technical Phone Screen"
              value={roundName}
              onChange={(e) => setRoundName(e.target.value)}
              disabled={loading}
              required
            />

            <Input
              label="Date & Time *"
              type="datetime-local"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
              disabled={loading}
              required
            />

            <Input
              label="Interviewer Names (comma-separated)"
              type="text"
              placeholder="e.g. Jane Smith, Bob Lee"
              value={interviewerNames}
              onChange={(e) => setInterviewerNames(e.target.value)}
              disabled={loading}
            />

            <Input
              label="Notes"
              type="text"
              placeholder="Preparation notes, topics to cover..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={loading}
            />

            {isEdit && (
              <div className={styles.selectGroup}>
                <label className={styles.selectLabel}>Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as typeof status)}
                  className={styles.select}
                  disabled={loading}
                >
                  <option value="scheduled">Scheduled</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            )}
          </div>

          <footer className={styles.footer}>
            <Button variant="secondary" size="sm" onClick={onClose} disabled={loading} type="button">
              Cancel
            </Button>
            <Button variant="primary" size="sm" loading={loading} type="submit">
              {isEdit ? 'Save Changes' : 'Schedule Interview'}
            </Button>
          </footer>
        </form>
      </div>
    </div>
  );
}
