'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession, signOut } from 'next-auth/react';
import {
  LayoutDashboard,
  Building2,
  ClipboardCheck,
  CalendarDays,
  FileText,
  MessageSquare,
  Sparkles,
  BarChart3,
  LogOut,
  Sun,
  Moon,
  FileSearch,
  type LucideIcon,
} from 'lucide-react';
import { useTheme } from '@/hooks/useTheme';
import styles from './Sidebar.module.css';

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

const navItems: NavItem[] = [
  { label: 'Job Tracker', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Companies', href: '/dashboard/companies', icon: Building2 },
  { label: 'Interviews', href: '/dashboard/interviews', icon: ClipboardCheck },
  { label: 'Calendar', href: '/dashboard/calendar', icon: CalendarDays },
  { label: 'Documents', href: '/dashboard/documents', icon: FileSearch },
  { label: 'Resume Studio', href: '/dashboard/resumes', icon: FileText },
  { label: 'AI Career Coach', href: '/dashboard/coach', icon: MessageSquare },
  { label: 'Interview Prep', href: '/dashboard/prep', icon: Sparkles },
  { label: 'Analytics', href: '/dashboard/analytics', icon: BarChart3 },
];

export default function Sidebar() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const [theme, toggleTheme] = useTheme();

  const email = session?.user?.email || '';
  const initial = email ? email.charAt(0).toUpperCase() : '?';
  const name = email ? email.split('@')[0] : 'User';

  return (
    <aside className={styles.sidebar} aria-label="Sidebar">
      <div className={styles.brand}>
        <span className={styles.brandText}>
          Career<span className={styles.brandAccent}>OS</span> AI
        </span>
      </div>

      <nav className={styles.nav} aria-label="Main">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href));

          return (
            <Link
              key={item.href}
              href={item.href}
              // Announces the current page to screen readers, which otherwise get no signal
              // from the purely visual active styling.
              aria-current={isActive ? 'page' : undefined}
              className={`${styles.navLink} ${isActive ? styles.activeNavLink : ''}`}
            >
              <Icon className={styles.navIcon} aria-hidden="true" />
              <span className={styles.brandText}>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className={styles.footer}>
        <div className={styles.userProfile}>
          <div className={styles.avatar}>{initial}</div>
          <div className={styles.userInfo}>
            <span className={styles.userName}>{name}</span>
            <span className={styles.userEmail}>{email}</span>
          </div>
        </div>

        <div className={styles.controls}>
          <button
            onClick={() => signOut({ callbackUrl: '/login' })}
            className={styles.signOutButton}
            title="Sign Out"
          >
            <LogOut className={styles.navIcon} />
            <span className={styles.signOutText}>Sign Out</span>
          </button>

          <button
            onClick={toggleTheme}
            className={styles.themeToggle}
            title={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? (
              <Sun className={styles.navIcon} />
            ) : (
              <Moon className={styles.navIcon} />
            )}
          </button>
        </div>
      </div>
    </aside>
  );
}
