'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Sparkles, Loader2, X } from 'lucide-react';
import { useToast } from '../ui/ToastProvider';
import styles from './builder.module.css';

/**
 * The "build my resume with AI" wizard.
 *
 * Asks for the few things a resume genuinely cannot be written without — name, target role,
 * seniority, skills — plus a free-text brief. Everything else is inferred. The form is
 * short on purpose: a twelve-field wizard in front of a generate button is a wall people
 * abandon, and the builder is right there to fill in the rest afterwards.
 */

const LEVELS = [
  { value: 'entry', label: 'Entry' },
  { value: 'mid', label: 'Mid' },
  { value: 'senior', label: 'Senior' },
  { value: 'lead', label: 'Lead / Staff' },
] as const;

export default function AIGenerateModal({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { toast } = useToast();

  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    targetRole: '',
    experienceLevel: 'mid' as (typeof LEVELS)[number]['value'],
    yearsExperience: 3,
    email: '',
    location: '',
    linkedin: '',
    skills: '',
    brief: '',
  });

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;

    setBusy(true);
    try {
      const res = await fetch('/api/v1/resumes/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: form.fullName.trim(),
          targetRole: form.targetRole.trim(),
          experienceLevel: form.experienceLevel,
          yearsExperience: Number(form.yearsExperience) || 0,
          email: form.email.trim() || undefined,
          location: form.location.trim() || undefined,
          linkedin: form.linkedin.trim() || undefined,
          skills: form.skills
            .split(',')
            .map((skill) => skill.trim())
            .filter(Boolean),
          brief: form.brief.trim(),
        }),
      });
      const payload = await res.json();

      if (!res.ok) {
        toast({
          variant: 'error',
          title: 'Could not generate that resume',
          description: payload.error?.message,
        });
        return;
      }

      toast({
        variant: 'success',
        title: 'Resume drafted',
        description:
          payload.source === 'model'
            ? 'Review every line before you send it — check the details it filled in.'
            : 'Built from a template because no model is configured. Replace the placeholder bullets.',
        durationMs: 8000,
      });

      router.push(`/dashboard/resumes/${payload.resume.id}`);
    } catch {
      toast({ variant: 'error', title: 'Network error', description: 'Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  const canSubmit = form.fullName.trim() !== '' && form.targetRole.trim() !== '';

  return (
    <div
      className={styles.modalBackdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-generate-title"
    >
      <form className={styles.modal} onSubmit={submit}>
        <header className={styles.modalHead}>
          <h2 id="ai-generate-title" className={styles.modalTitle}>
            <Sparkles size={16} aria-hidden="true" />
            Build a resume with AI
          </h2>
          <button
            type="button"
            className={styles.iconButton}
            onClick={onClose}
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </header>

        <div className={styles.modalBody}>
          <div className={styles.grid2}>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Full name *</span>
              <input
                className={styles.input}
                value={form.fullName}
                onChange={(event) => set('fullName', event.target.value)}
                placeholder="Ada Lovelace"
                required
              />
            </label>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>Target role *</span>
              <input
                className={styles.input}
                value={form.targetRole}
                onChange={(event) => set('targetRole', event.target.value)}
                placeholder="Senior Backend Engineer"
                required
              />
            </label>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>Seniority</span>
              <select
                className={styles.input}
                value={form.experienceLevel}
                onChange={(event) =>
                  set('experienceLevel', event.target.value as typeof form.experienceLevel)
                }
              >
                {LEVELS.map((level) => (
                  <option key={level.value} value={level.value}>
                    {level.label}
                  </option>
                ))}
              </select>
            </label>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>Years of experience</span>
              <input
                type="number"
                min={0}
                max={60}
                className={styles.input}
                value={form.yearsExperience}
                onChange={(event) => set('yearsExperience', Number(event.target.value))}
              />
            </label>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>Email</span>
              <input
                type="email"
                className={styles.input}
                value={form.email}
                onChange={(event) => set('email', event.target.value)}
                placeholder="you@example.com"
              />
            </label>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>Location</span>
              <input
                className={styles.input}
                value={form.location}
                onChange={(event) => set('location', event.target.value)}
                placeholder="Berlin, DE"
              />
            </label>
          </div>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>Skills (comma separated)</span>
            <input
              className={styles.input}
              value={form.skills}
              onChange={(event) => set('skills', event.target.value)}
              placeholder="TypeScript, PostgreSQL, AWS, Kubernetes"
            />
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>
              Your background — roles, achievements, education
            </span>
            <textarea
              className={styles.textarea}
              rows={6}
              value={form.brief}
              onChange={(event) => set('brief', event.target.value)}
              placeholder={
                'Write freely. For example:\n' +
                '3 years at Acme as a backend engineer, built their payments service, ' +
                'cut checkout errors by about 40%. Before that, 2 years at a startup doing ' +
                'Node and React. CS degree from State University, 2019.'
              }
            />
            <span className={styles.fieldHint}>
              The more concrete detail you give — especially numbers — the less it has to
              leave as a placeholder for you to fill in.
            </span>
          </label>
        </div>

        <footer className={styles.modalFoot}>
          <button type="button" className={styles.toolbarButton} onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className={`${styles.toolbarButton} ${styles.toolbarPrimary}`}
            disabled={busy || !canSubmit}
          >
            {busy ? (
              <Loader2 size={15} className={styles.spin} aria-hidden="true" />
            ) : (
              <Sparkles size={15} aria-hidden="true" />
            )}
            {busy ? 'Writing your resume…' : 'Generate resume'}
          </button>
        </footer>
      </form>
    </div>
  );
}
