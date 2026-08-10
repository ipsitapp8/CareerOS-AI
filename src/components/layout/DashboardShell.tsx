import React from 'react';
import Sidebar from './Sidebar';
import styles from './DashboardShell.module.css';

interface DashboardShellProps {
  children: React.ReactNode;
  title?: string;
}

export default function DashboardShell({ children, title }: DashboardShellProps) {
  return (
    <div className={styles.container}>
      <Sidebar />
      {/* Target of the layout's skip link, so keyboard users can bypass the sidebar nav. */}
      <main id="main" className={styles.main}>
        {title && (
          <header className={styles.header}>
            <h1 className={styles.headerTitle}>{title}</h1>
          </header>
        )}
        <div className={styles.content}>{children}</div>
      </main>
    </div>
  );
}
export { DashboardShell };
