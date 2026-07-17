'use client';

import React from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import Button from '../components/ui/Button';
import styles from './landing.module.css';

export default function Home() {
  const { data: session, status } = useSession();
  const isLoading = status === 'loading';

  return (
    <main className={styles.container}>
      <div className={styles.hero}>
        <div className={styles.logo}>
          Career<span className={styles.logoAccent}>OS</span> AI
        </div>
        <h1 className={styles.title}>
          The intelligent workspace for your job search.
        </h1>
        <p className={styles.description}>
          Track applications, optimize resumes, practice mock interviews, and access real-time funnel metrics — all in one unified, beautifully designed workspace.
        </p>

        <div className={styles.actions}>
          {isLoading ? (
            <Button className={styles.btn} loading disabled>
              Loading
            </Button>
          ) : session ? (
            <Link href="/dashboard" style={{ textDecoration: 'none' }}>
              <Button className={styles.btn} variant="primary">
                Go to Dashboard
              </Button>
            </Link>
          ) : (
            <>
              <Link href="/login" style={{ textDecoration: 'none' }}>
                <Button className={styles.btn} variant="primary">
                  Sign In
                </Button>
              </Link>
              <Link href="/signup" style={{ textDecoration: 'none' }}>
                <Button className={styles.btn} variant="secondary">
                  Create Account
                </Button>
              </Link>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
