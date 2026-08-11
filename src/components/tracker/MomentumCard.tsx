'use client';

import React, { useState } from 'react';
import { Flame, Target, Check, Loader2 } from 'lucide-react';
import { useApiResource } from '@/hooks/useApiResource';
import { useToast } from '../ui/ToastProvider';
import styles from './MomentumCard.module.css';

/**
 * The weekly momentum panel on the dashboard.
 *
 * Leads with the one action worth taking rather than the number, because the number is only
 * useful as a way of deciding what to do next. The component breakdown is shown underneath
 * so the score is never a black box the user has to trust.
 */

interface MomentumComponent {
  label: string;
  score: number;
  max: number;
  detail: string;
}

interface Momentum {
  score: number;
  band: 'stalled' | 'building' | 'strong';
  streakWeeks: number;
  weeklyGoal: number;
  components: MomentumComponent[];
  nextAction: string;
}

const BAND_LABELS: Record<Momentum['band'], string> = {
  stalled: 'Stalled',
  building: 'Building',
  strong: 'Strong',
};

export default function MomentumCard() {
  const { toast } = useToast();
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalValue, setGoalValue] = useState(5);
  const [saving, setSaving] = useState(false);

  const {
    data: momentum,
    setData: setMomentum,
    loading,
  } = useApiResource<Momentum | null>(
    '/api/v1/momentum',
    (payload) => (payload as { momentum?: Momentum }).momentum ?? null,
    null
  );

  const saveGoal = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/v1/momentum', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ weeklyApplicationGoal: goalValue }),
      });
      const payload = await res.json();

      if (!res.ok) {
        toast({
          variant: 'error',
          title: 'Could not update your goal',
          description: payload.error?.message,
        });
        return;
      }

      // The endpoint returns the rescored momentum, so the card updates without a refetch.
      setMomentum(payload.momentum);
      setEditingGoal(false);
    } catch {
      toast({ variant: 'error', title: 'Network error', description: 'Please try again.' });
    } finally {
      setSaving(false);
    }
  };

  if (loading || !momentum) {
    return <div className={styles.card} aria-busy="true" />;
  }

  return (
    <section className={styles.card} aria-label="Weekly momentum">
      <header className={styles.head}>
        <div className={styles.scoreBlock}>
          <span className={`${styles.score} ${styles[momentum.band]}`}>{momentum.score}</span>
          <div>
            <p className={styles.bandLabel}>{BAND_LABELS[momentum.band]} momentum</p>
            <p className={styles.subLabel}>This week&rsquo;s activity, out of 100</p>
          </div>
        </div>

        {momentum.streakWeeks > 0 && (
          <span className={styles.streak} title="Consecutive weeks with at least one application">
            <Flame size={14} aria-hidden="true" />
            {momentum.streakWeeks} week{momentum.streakWeeks === 1 ? '' : 's'}
          </span>
        )}
      </header>

      <p className={styles.nextAction}>{momentum.nextAction}</p>

      <ul className={styles.components}>
        {momentum.components.map((component) => (
          <li key={component.label} className={styles.component}>
            <div className={styles.componentHead}>
              <span className={styles.componentLabel}>{component.label}</span>
              <span className={styles.componentDetail}>{component.detail}</span>
            </div>
            <div
              className={styles.track}
              role="progressbar"
              aria-valuenow={component.score}
              aria-valuemin={0}
              aria-valuemax={component.max}
              aria-label={component.label}
            >
              <div
                className={styles.fill}
                style={{ width: `${(component.score / component.max) * 100}%` }}
              />
            </div>
          </li>
        ))}
      </ul>

      <footer className={styles.foot}>
        {editingGoal ? (
          <div className={styles.goalEditor}>
            <label className={styles.goalLabel} htmlFor="weekly-goal">
              Applications per week
            </label>
            <input
              id="weekly-goal"
              type="number"
              min={1}
              max={100}
              className={styles.goalInput}
              value={goalValue}
              onChange={(event) => setGoalValue(Number(event.target.value))}
            />
            <button
              type="button"
              className={styles.goalButton}
              onClick={saveGoal}
              disabled={saving}
            >
              {saving ? (
                <Loader2 size={13} className={styles.spin} aria-hidden="true" />
              ) : (
                <Check size={13} aria-hidden="true" />
              )}
              Save
            </button>
            <button
              type="button"
              className={styles.goalCancel}
              onClick={() => setEditingGoal(false)}
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            className={styles.goalButton}
            onClick={() => {
              setGoalValue(momentum.weeklyGoal);
              setEditingGoal(true);
            }}
          >
            <Target size={13} aria-hidden="true" />
            Change weekly goal
          </button>
        )}
      </footer>
    </section>
  );
}
