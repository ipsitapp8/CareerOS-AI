'use client';

import React, { useCallback, useMemo, useState } from 'react';
import { Mic, MicOff, Play, RotateCcw, SkipForward, Trash2, Check } from 'lucide-react';
import Button from '../ui/Button';
import ErrorBanner from '../ui/ErrorBanner';
import { useApiResource } from '@/hooks/useApiResource';
import { useCountdown } from '@/hooks/useCountdown';
import { useDictation } from '@/hooks/useDictation';
import { analyzeAnswer, scoreBand, type StarCoverage } from '@/services/prep/scoring';
import styles from './MockInterview.module.css';

type Difficulty = 'warmup' | 'standard' | 'hard';

interface ApplicationOption {
  id: string;
  jobTitle: string;
  company: { name: string };
}

interface AnswerRecord {
  questionIndex: number;
  question: string;
  answer: string;
  durationSeconds: number;
  skipped: boolean;
  score: number;
  starCoverage: StarCoverage;
  feedback: string[];
}

interface SessionRecord {
  id: string;
  roleLabel: string;
  difficulty: Difficulty;
  status: 'in_progress' | 'completed' | 'abandoned';
  questionCount: number;
  secondsPerQuestion: number;
  questions: string[];
  overallScore: number | null;
  startedAt: string;
  completedAt: string | null;
  answers: AnswerRecord[];
}

interface SessionSummary {
  id: string;
  roleLabel: string;
  difficulty: Difficulty;
  status: string;
  questionCount: number;
  overallScore: number | null;
  startedAt: string;
}

const DIFFICULTIES: { value: Difficulty; label: string }[] = [
  { value: 'warmup', label: 'Warm-up' },
  { value: 'standard', label: 'Standard' },
  { value: 'hard', label: 'Hard' },
];

const DURATIONS = [60, 90, 120, 180, 300];
const EMPTY_APPLICATIONS: ApplicationOption[] = [];
const EMPTY_SESSIONS: SessionSummary[] = [];

const STAR_KEYS: (keyof StarCoverage)[] = ['situation', 'task', 'action', 'result'];

function formatClock(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function scoreColor(score: number) {
  if (score >= 80) return 'var(--status-success)';
  if (score >= 65) return 'var(--status-info)';
  if (score >= 45) return 'var(--status-warning)';
  return 'var(--status-error)';
}

export default function MockInterview() {
  const [phase, setPhase] = useState<'setup' | 'live' | 'report'>('setup');
  const [session, setSession] = useState<SessionRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  // Setup form
  const [applicationId, setApplicationId] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty>('standard');
  const [questionCount, setQuestionCount] = useState(5);
  const [secondsPerQuestion, setSecondsPerQuestion] = useState(120);

  const { data: applications } = useApiResource<ApplicationOption[]>(
    '/api/v1/applications',
    (payload) => (payload as { applications?: ApplicationOption[] }).applications ?? [],
    EMPTY_APPLICATIONS
  );

  const {
    data: history,
    refresh: refreshHistory,
    error: historyError,
  } = useApiResource<SessionSummary[]>(
    '/api/v1/prep/sessions',
    (payload) => (payload as { sessions?: SessionSummary[] }).sessions ?? [],
    EMPTY_SESSIONS
  );

  const startSession = useCallback(async () => {
    setStarting(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/prep/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applicationId: applicationId || null,
          difficulty,
          questionCount,
          secondsPerQuestion,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? 'Could not start the session.');
        return;
      }
      setSession(data.session);
      setPhase('live');
    } catch {
      setError('Network error. Check your connection and try again.');
    } finally {
      setStarting(false);
    }
  }, [applicationId, difficulty, questionCount, secondsPerQuestion]);

  const openSession = useCallback(async (id: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/v1/prep/sessions/${id}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? 'Could not open that session.');
        return;
      }
      setSession(data.session);
      setPhase(data.session.status === 'completed' ? 'report' : 'live');
    } catch {
      setError('Network error. Check your connection and try again.');
    }
  }, []);

  const finishSession = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/v1/prep/sessions/${id}`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setSession(data.session);
        setPhase('report');
        void refreshHistory();
      } else {
        setError(data?.error?.message ?? 'Could not finish the session.');
      }
    } catch {
      setError('Network error while finishing the session.');
    }
  }, [refreshHistory]);

  const reset = useCallback(() => {
    setSession(null);
    setPhase('setup');
    setError(null);
    void refreshHistory();
  }, [refreshHistory]);

  return (
    <div className={styles.container}>
      <ErrorBanner message={error ?? historyError} onRetry={refreshHistory} />

      {phase === 'setup' && (
        <>
          <section className={styles.card}>
            <h2 className={styles.cardTitle}>Mock interview</h2>
            <p className={styles.cardSubtitle}>
              A timed behavioural round. Answer out loud or type — each response is scored on
              STAR structure, quantified impact, ownership language, filler words, and pacing.
              Runs entirely offline; no API key needed.
            </p>

            <div className={styles.setupGrid}>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="mi-app">
                  Target role
                </label>
                <select
                  id="mi-app"
                  className={styles.select}
                  value={applicationId}
                  onChange={(e) => setApplicationId(e.target.value)}
                >
                  <option value="">General interview</option>
                  {applications.map((app) => (
                    <option key={app.id} value={app.id}>
                      {app.jobTitle} — {app.company.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.field}>
                <span className={styles.label}>Difficulty</span>
                <div className={styles.segmented} role="group" aria-label="Difficulty">
                  {DIFFICULTIES.map((d) => (
                    <button
                      key={d.value}
                      type="button"
                      aria-pressed={difficulty === d.value}
                      className={`${styles.segment} ${difficulty === d.value ? styles.segmentActive : ''}`}
                      onClick={() => setDifficulty(d.value)}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.field}>
                <label className={styles.label} htmlFor="mi-count">
                  Questions
                </label>
                <select
                  id="mi-count"
                  className={styles.select}
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                >
                  {[3, 4, 5, 6, 7, 8].map((n) => (
                    <option key={n} value={n}>
                      {n} questions
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.field}>
                <label className={styles.label} htmlFor="mi-seconds">
                  Time per answer
                </label>
                <select
                  id="mi-seconds"
                  className={styles.select}
                  value={secondsPerQuestion}
                  onChange={(e) => setSecondsPerQuestion(Number(e.target.value))}
                >
                  {DURATIONS.map((s) => (
                    <option key={s} value={s}>
                      {s < 60 ? `${s} seconds` : `${s / 60} minute${s > 60 ? 's' : ''}`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className={styles.setupActions}>
              <Button variant="primary" onClick={startSession} loading={starting} disabled={starting}>
                <Play size={15} style={{ marginRight: 6 }} />
                Start interview
              </Button>
            </div>
          </section>

          <SessionHistory sessions={history} onOpen={openSession} onChanged={refreshHistory} />
        </>
      )}

      {phase === 'live' && session && (
        <LiveSession
          session={session}
          onFinish={() => finishSession(session.id)}
          onAnswerSaved={(answer) =>
            setSession((current) =>
              current
                ? {
                    ...current,
                    answers: [
                      ...current.answers.filter((a) => a.questionIndex !== answer.questionIndex),
                      answer,
                    ],
                  }
                : current
            )
          }
          onError={setError}
        />
      )}

      {phase === 'report' && session && <SessionReport session={session} onRestart={reset} />}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function LiveSession({
  session,
  onFinish,
  onAnswerSaved,
  onError,
}: {
  session: SessionRecord;
  onFinish: () => void;
  onAnswerSaved: (answer: AnswerRecord) => void;
  onError: (message: string) => void;
}) {
  const [index, setIndex] = useState(() => session.answers.length);
  const [submitting, setSubmitting] = useState(false);

  const advance = useCallback(() => {
    if (index + 1 >= session.questions.length) onFinish();
    else setIndex((i) => i + 1);
  }, [index, session.questions.length, onFinish]);

  return (
    <QuestionStage
      // Remounts per question, which resets the textarea and restarts the countdown
      // without a prop-to-state sync effect.
      key={index}
      session={session}
      index={index}
      submitting={submitting}
      setSubmitting={setSubmitting}
      onAnswerSaved={onAnswerSaved}
      onAdvance={advance}
      onError={onError}
    />
  );
}

function QuestionStage({
  session,
  index,
  submitting,
  setSubmitting,
  onAnswerSaved,
  onAdvance,
  onError,
}: {
  session: SessionRecord;
  index: number;
  submitting: boolean;
  setSubmitting: (value: boolean) => void;
  onAnswerSaved: (answer: AnswerRecord) => void;
  onAdvance: () => void;
  onError: (message: string) => void;
}) {
  const [answer, setAnswer] = useState('');
  const [autoSubmitted, setAutoSubmitted] = useState(false);

  const question = session.questions[index];
  const total = session.questions.length;
  const isLast = index === total - 1;

  const submit = useCallback(
    async (skipped: boolean, elapsed: number) => {
      setSubmitting(true);
      try {
        const res = await fetch(`/api/v1/prep/sessions/${session.id}/answers`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            questionIndex: index,
            answer: skipped ? '' : answer,
            durationSeconds: elapsed,
            skipped,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          onError(data?.error?.message ?? 'Could not save that answer.');
          return;
        }
        onAnswerSaved(data.answer);
        onAdvance();
      } catch {
        onError('Network error while saving your answer.');
      } finally {
        setSubmitting(false);
      }
    },
    [answer, index, session.id, onAnswerSaved, onAdvance, onError, setSubmitting]
  );

  const { remaining, elapsed } = useCountdownForStage(session.secondsPerQuestion, () => {
    // Time is up: bank whatever has been written rather than discarding it.
    if (!autoSubmitted && !submitting) {
      setAutoSubmitted(true);
      void submit(false, session.secondsPerQuestion);
    }
  });

  const dictation = useDictationForStage(setAnswer);

  // Recomputed per keystroke to drive the live STAR chips. Cheap and pure.
  const live = useMemo(
    () => analyzeAnswer(answer, { durationSeconds: elapsed, secondsAllowed: session.secondsPerQuestion }),
    [answer, elapsed, session.secondsPerQuestion]
  );

  const fraction = remaining / session.secondsPerQuestion;
  const circumference = 2 * Math.PI * 24;

  return (
    <section className={styles.card}>
      <div className={styles.liveHeader}>
        <div>
          <p className={styles.progressMeta}>
            Question {index + 1} of {total} · {session.roleLabel}
          </p>
          <div className={styles.progressDots}>
            {session.questions.map((_, i) => (
              <span
                key={i}
                className={`${styles.dot} ${i < index ? styles.dotDone : ''} ${i === index ? styles.dotCurrent : ''}`}
              />
            ))}
          </div>
        </div>

        <div className={styles.timer}>
          <div className={styles.ring}>
            <svg width="54" height="54" className={styles.ringSvg} aria-hidden="true">
              <circle cx="27" cy="27" r="24" className={styles.ringTrack} />
              <circle
                cx="27"
                cy="27"
                r="24"
                className={`${styles.ringProgress} ${fraction <= 0.1 ? styles.ringDanger : fraction <= 0.25 ? styles.ringWarning : ''}`}
                strokeDasharray={circumference}
                strokeDashoffset={circumference * (1 - fraction)}
              />
            </svg>
            <span className={styles.ringLabel} role="timer" aria-live="off">
              {formatClock(remaining)}
            </span>
          </div>
        </div>
      </div>

      <h2 className={styles.question}>{question}</h2>

      <div className={styles.answerBox}>
        <textarea
          className={styles.textarea}
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          placeholder="Start with the situation, then what you had to do, the steps you personally took, and how it turned out…"
          aria-label="Your answer"
          autoFocus
        />
      </div>

      <div className={styles.answerMeta}>
        <div className={styles.starStrip}>
          {STAR_KEYS.map((key) => (
            <span
              key={key}
              className={`${styles.starChip} ${live.starCoverage[key] ? styles.starChipOn : ''}`}
              title={`${key} — ${live.starCoverage[key] ? 'detected' : 'not detected yet'}`}
            >
              {live.starCoverage[key] && <Check size={11} />}
              {key.charAt(0).toUpperCase()}
              <span style={{ opacity: 0.75 }}>{key.slice(1)}</span>
            </span>
          ))}
        </div>
        <span>
          {live.metrics.wordCount} words
          {live.metrics.quantifiedClaims > 0 && ` · ${live.metrics.quantifiedClaims} quantified`}
          {live.metrics.fillerCount > 0 && ` · ${live.metrics.fillerCount} filler`}
        </span>
      </div>

      {dictation.error && (
        <p className={styles.answerMeta} role="status">
          {dictation.error}
        </p>
      )}

      <div className={styles.liveActions}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button variant="secondary" onClick={() => submit(true, elapsed)} disabled={submitting}>
            <SkipForward size={15} style={{ marginRight: 6 }} />
            Skip
          </Button>
          {dictation.supported && (
            <button
              type="button"
              onClick={dictation.toggle}
              className={`${styles.dictateBtn} ${dictation.listening ? styles.dictateActive : ''}`}
              aria-pressed={dictation.listening}
            >
              {dictation.listening ? (
                <>
                  <span className={styles.recDot} aria-hidden="true" />
                  Stop dictation
                </>
              ) : (
                <>
                  <Mic size={15} />
                  Answer out loud
                </>
              )}
            </button>
          )}
          {!dictation.supported && (
            <span className={styles.dictateBtn} style={{ opacity: 0.55 }}>
              <MicOff size={15} />
              Dictation unavailable in this browser
            </span>
          )}
        </div>

        <Button
          variant="primary"
          onClick={() => submit(false, elapsed)}
          loading={submitting}
          disabled={submitting || answer.trim().length === 0}
        >
          {isLast ? 'Submit & finish' : 'Submit answer'}
        </Button>
      </div>
    </section>
  );
}

/* Thin wrappers keep the hook imports co-located with where they're used. */
function useCountdownForStage(seconds: number, onExpire: () => void) {
  return useCountdown(seconds, { running: true, onExpire });
}

function useDictationForStage(setAnswer: React.Dispatch<React.SetStateAction<string>>) {
  return useDictation({
    onTranscript: (text) => setAnswer((current) => (current ? `${current} ${text}` : text)),
  });
}

/* ------------------------------------------------------------------ */

function SessionReport({ session, onRestart }: { session: SessionRecord; onRestart: () => void }) {
  const score = session.overallScore ?? 0;
  const band = scoreBand(score);
  const answered = session.answers.filter((a) => !a.skipped).length;

  const ordered = [...session.answers].sort((a, b) => a.questionIndex - b.questionIndex);

  return (
    <>
      <section className={styles.card}>
        <div className={styles.scoreHero}>
          <span className={`${styles.bigScore} ${styles[band.tone]}`}>{score}</span>
          <div>
            <p className={styles.bandLabel}>{band.label}</p>
            <p className={styles.bandMeta}>
              {session.roleLabel} · {answered} of {session.questions.length} answered ·{' '}
              {session.difficulty} difficulty
            </p>
          </div>
        </div>

        <div className={styles.reportActions}>
          <Button variant="primary" onClick={onRestart}>
            <RotateCcw size={15} style={{ marginRight: 6 }} />
            New session
          </Button>
        </div>
      </section>

      <section className={styles.card}>
        <h3 className={styles.cardTitle}>Answer breakdown</h3>
        <p className={styles.cardSubtitle}>
          Every point is explainable — the rubric is deterministic, so the same answer always
          scores the same.
        </p>

        <div className={styles.answerList} style={{ marginTop: 'var(--spacing-md)' }}>
          {ordered.map((answer) => (
            <article
              key={answer.questionIndex}
              className={styles.answerCard}
              style={{ '--score-color': scoreColor(answer.score) } as React.CSSProperties}
            >
              <div className={styles.answerHead}>
                <p className={styles.answerQuestion}>{answer.question}</p>
                <span className={styles.answerScore} style={{ color: scoreColor(answer.score) }}>
                  {answer.score}
                </span>
              </div>

              <div className={styles.starStrip} style={{ marginTop: 10 }}>
                {STAR_KEYS.map((key) => (
                  <span
                    key={key}
                    className={`${styles.starChip} ${answer.starCoverage[key] ? styles.starChipOn : ''}`}
                  >
                    {answer.starCoverage[key] && <Check size={11} />}
                    {key.charAt(0).toUpperCase() + key.slice(1)}
                  </span>
                ))}
              </div>

              <p className={`${styles.answerText} ${answer.skipped ? styles.skipped : ''}`}>
                {answer.skipped ? 'Skipped.' : answer.answer}
              </p>

              {answer.feedback.length > 0 && (
                <ul className={styles.feedbackList}>
                  {answer.feedback.map((note) => (
                    <li key={note} className={styles.feedbackItem}>
                      {note}
                    </li>
                  ))}
                </ul>
              )}

              <div className={styles.metricRow}>
                <span>{formatClock(answer.durationSeconds)} used</span>
              </div>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}

/* ------------------------------------------------------------------ */

function SessionHistory({
  sessions,
  onOpen,
  onChanged,
}: {
  sessions: SessionSummary[];
  onOpen: (id: string) => void;
  onChanged: () => void;
}) {
  const [deleting, setDeleting] = useState<string | null>(null);

  const remove = async (id: string) => {
    setDeleting(id);
    try {
      await fetch(`/api/v1/prep/sessions/${id}`, { method: 'DELETE' });
      onChanged();
    } finally {
      setDeleting(null);
    }
  };

  if (sessions.length === 0) return null;

  return (
    <section className={styles.card}>
      <h3 className={styles.cardTitle}>Past sessions</h3>
      <div className={styles.historyList}>
        {sessions.map((s) => (
          <div key={s.id} className={styles.historyRow}>
            <button
              type="button"
              onClick={() => onOpen(s.id)}
              style={{ flex: 1, textAlign: 'left', background: 'none' }}
            >
              <span className={styles.historyRole}>{s.roleLabel}</span>
              <span className={styles.historyMeta}>
                {new Date(s.startedAt).toLocaleDateString()} · {s.questionCount} questions ·{' '}
                {s.status === 'completed' ? s.difficulty : 'in progress'}
              </span>
            </button>
            <span
              className={styles.historyScore}
              style={{ color: s.overallScore === null ? 'var(--text-muted)' : scoreColor(s.overallScore) }}
            >
              {s.overallScore ?? '—'}
            </span>
            <button
              type="button"
              onClick={() => remove(s.id)}
              disabled={deleting === s.id}
              aria-label={`Delete session for ${s.roleLabel}`}
              style={{ color: 'var(--text-muted)', padding: 4 }}
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
