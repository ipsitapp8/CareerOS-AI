import Link from 'next/link';
import type { Metadata } from 'next';
import Button from '@/components/ui/Button';
import styles from './status.module.css';

export const metadata: Metadata = {
  title: 'Page not found',
  // A 404 is not worth a crawler's budget, and shouldn't compete in search results.
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <main id="main" className={styles.container}>
      <p className={styles.code}>404</p>
      <h1 className={styles.title}>We couldn&apos;t find that page</h1>
      <p className={styles.body}>
        The link may be out of date, or the record it pointed to has since been deleted.
      </p>
      <div className={styles.actions}>
        <Link href="/dashboard">
          <Button variant="primary">Back to dashboard</Button>
        </Link>
        <Link href="/">
          <Button variant="secondary">Go home</Button>
        </Link>
      </div>
    </main>
  );
}
