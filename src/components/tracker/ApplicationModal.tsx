'use client';

import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { Application, PipelineStage, PIPELINE_STAGES } from '../../types';
import Button from '../ui/Button';
import Input from '../ui/Input';
import styles from './ApplicationModal.module.css';

interface ApplicationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (app: Application) => void;
  application?: Application;
}

export default function ApplicationModal({
  isOpen,
  onClose,
  onSave,
  application,
}: ApplicationModalProps) {
  const isEdit = !!application;

  // Seeded directly from props rather than synced by an effect. The parent passes a `key`
  // derived from the application id, so React remounts this component — and re-runs these
  // initialisers — whenever a different application is opened.
  const [jobTitle, setJobTitle] = useState(application?.jobTitle ?? '');
  const [companyName, setCompanyName] = useState(application?.company.name ?? '');
  const [stage, setStage] = useState<PipelineStage>(application?.stage ?? 'wishlist');
  const [jobUrl, setJobUrl] = useState(application?.jobUrl ?? '');
  const [salaryRange, setSalaryRange] = useState(application?.salaryRange ?? '');
  const [targetDate, setTargetDate] = useState(application?.targetDate ?? '');
  const [referralInfo, setReferralInfo] = useState(application?.referralInfo ?? '');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Handle ESC key close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobTitle || !companyName) {
      setError('Job Title and Company Name are required.');
      return;
    }

    setLoading(true);
    setError('');

    // Prepend https:// if url is typed but protocol is missing
    let formattedUrl = jobUrl.trim();
    if (formattedUrl && !/^https?:\/\//i.test(formattedUrl)) {
      formattedUrl = `https://${formattedUrl}`;
    }

    const payload = {
      jobTitle: jobTitle.trim(),
      companyName: companyName.trim(),
      stage,
      jobUrl: formattedUrl || null,
      salaryRange: salaryRange.trim() || null,
      targetDate: targetDate || null,
      referralInfo: referralInfo.trim() || null,
    };

    try {
      const url = isEdit ? `/api/v1/applications/${application.id}` : '/api/v1/applications';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (res.ok) {
        onSave(data.application);
        onClose();
      } else {
        setError(data.error?.message || 'Failed to save application');
      }
    } catch (err) {
      console.error('Save application error:', err);
      setError('A connection error occurred. Please try again.');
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
            {isEdit ? 'Edit Application' : 'Add New Application'}
          </h2>
          <button className={styles.closeBtn} onClick={onClose} aria-label="Close dialog">
            <X size={18} />
          </button>
        </header>

        <form onSubmit={handleSubmit}>
          <div className={styles.body}>
            {error && <div className={styles.error} style={{ color: 'var(--status-error)', fontSize: 'var(--font-size-xs)' }}>{error}</div>}

            <Input
              label="Job Title *"
              type="text"
              placeholder="e.g. Frontend Engineer"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              disabled={loading}
              required
            />

            <Input
              label="Company Name *"
              type="text"
              placeholder="e.g. Stripe"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              disabled={loading || isEdit} // Prevent shifting companies directly for simplicity
              required
            />

            <div className={styles.formRow}>
              <div className={styles.selectGroup}>
                <label className={styles.selectLabel}>Pipeline Stage</label>
                <select
                  value={stage}
                  onChange={(e) => setStage(e.target.value as PipelineStage)}
                  className={styles.select}
                  disabled={loading}
                >
                  {PIPELINE_STAGES.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <Input
                label="Salary Range"
                type="text"
                placeholder="e.g. $120k - $150k"
                value={salaryRange}
                onChange={(e) => setSalaryRange(e.target.value)}
                disabled={loading}
              />
            </div>

            <div className={styles.formRow}>
              <Input
                label="Target Deadline"
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                disabled={loading}
              />

              <Input
                label="Job URL"
                type="text"
                placeholder="https://example.com/jobs/1"
                value={jobUrl}
                onChange={(e) => setJobUrl(e.target.value)}
                disabled={loading}
              />
            </div>

            <Input
              label="Referrals & Networking Contacts"
              type="text"
              placeholder="e.g. Jane Miller (LI Recruiter), John (Tech Lead)"
              value={referralInfo}
              onChange={(e) => setReferralInfo(e.target.value)}
              disabled={loading}
            />
          </div>

          <footer className={styles.footer}>
            <Button variant="secondary" size="sm" onClick={onClose} disabled={loading} type="button">
              Cancel
            </Button>
            <Button variant="primary" size="sm" loading={loading} type="submit">
              {isEdit ? 'Save Changes' : 'Create Application'}
            </Button>
          </footer>
        </form>
      </div>
    </div>
  );
}
