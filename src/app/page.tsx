'use client';

import React from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { KanbanSquare, FileSearch, CalendarClock, BarChart3 } from 'lucide-react';
import Button from '../components/ui/Button';
import styles from './landing.module.css';

/** Illustrative board content for the hero preview — not live data. */
const PREVIEW_COLUMNS = [
  {
    stage: 'Wishlist',
    color: '#71717a',
    cards: [{ company: 'Stripe', role: 'Backend Engineer', score: 78 }],
  },
  {
    stage: 'Applied',
    color: '#3b82f6',
    cards: [
      { company: 'Vercel', role: 'Frontend Engineer', score: 74 },
      { company: 'Notion', role: 'Full-Stack Engineer', score: 69 },
    ],
  },
  {
    stage: 'Interviewing',
    color: '#f59e0b',
    cards: [{ company: 'Linear', role: 'Product Engineer', score: 91 }],
  },
  {
    stage: 'Offer',
    color: '#10b981',
    cards: [{ company: 'Figma', role: 'Senior Engineer', score: 88 }],
  },
];

const FEATURES = [
  {
    icon: KanbanSquare,
    title: 'A pipeline, not a spreadsheet',
    body: 'Drag applications between five stages. Updates apply instantly and roll back on their own if the server rejects them.',
  },
  {
    icon: FileSearch,
    title: 'Resumes scored against the job',
    body: 'Write in Markdown with live preview, then score a draft against a specific posting to see missing keywords and concrete tailoring advice.',
  },
  {
    icon: CalendarClock,
    title: 'Interviews and deadlines in one place',
    body: 'Schedule rounds against an application, track who you met, and see every interview and target date on one calendar.',
  },
  {
    icon: BarChart3,
    title: 'Funnel metrics that are honest',
    body: 'Conversion rates measured against applications you actually submitted — a long wishlist never inflates or deflates the numbers.',
  },
];

export default function Home() {
  const { data: session, status } = useSession();
  const isLoading = status === 'loading';

  return (
    <main id="main" className={styles.container}>
      <section className={styles.hero}>
        <div className={styles.heroInner}>
          <p className={styles.logo}>
            Career<span className={styles.logoAccent}>OS</span> AI
          </p>

          <span className={styles.badge}>
            <span className={styles.badgeDot} aria-hidden="true" />
            Works without an API key
          </span>

          <h1 className={styles.title}>
            The intelligent workspace for your <span className={styles.titleAccent}>job search</span>.
          </h1>

          <p className={styles.description}>
            Track every application, tailor resumes with ATS-style scoring, prepare for
            interviews, and watch your funnel metrics — in one place instead of five tabs and
            a spreadsheet.
          </p>

          <div className={styles.actions}>
            {isLoading ? (
              <Button className={styles.btn} loading disabled>
                Loading
              </Button>
            ) : session ? (
              <Link href="/dashboard">
                <Button className={styles.btn} variant="primary">
                  Go to Dashboard
                </Button>
              </Link>
            ) : (
              <>
                <Link href="/signup">
                  <Button className={styles.btn} variant="primary">
                    Create Account
                  </Button>
                </Link>
                <Link href="/login">
                  <Button className={styles.btn} variant="secondary">
                    Sign In
                  </Button>
                </Link>
              </>
            )}
          </div>

          {!session && !isLoading && (
            <p className={styles.note}>Free, no credit card, no email verification step.</p>
          )}
        </div>
      </section>

      <section className={styles.preview} aria-label="Preview of the application pipeline">
        <div className={styles.board}>
          {PREVIEW_COLUMNS.map((column) => (
            <div key={column.stage} className={styles.column}>
              <div className={styles.columnHeader}>
                <span>{column.stage}</span>
                <span className={styles.columnCount}>{column.cards.length}</span>
              </div>
              {column.cards.map((card) => (
                <div
                  key={card.company}
                  className={styles.card}
                  style={{ '--stage-color': column.color } as React.CSSProperties}
                >
                  <p className={styles.cardCompany}>{card.company}</p>
                  <p className={styles.cardRole}>{card.role}</p>
                  <p className={styles.cardScore}>{card.score} match</p>
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>

      <section className={styles.features}>
        {FEATURES.map(({ icon: Icon, title, body }) => (
          <article key={title} className={styles.feature}>
            <span className={styles.featureIcon} aria-hidden="true">
              <Icon size={18} />
            </span>
            <h2 className={styles.featureTitle}>{title}</h2>
            <p className={styles.featureBody}>{body}</p>
          </article>
        ))}
      </section>

      <footer className={styles.footer}>
        CareerOS AI — built with Next.js, PostgreSQL, and Drizzle ORM.
      </footer>
    </main>
  );
}
