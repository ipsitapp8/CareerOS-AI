'use client';

import React, { useEffect, useState } from 'react';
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
} from 'lucide-react';
import styles from './Sidebar.module.css';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<any>;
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
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  // Initialize theme from document element
  useEffect(() => {
    const docTheme = document.documentElement.getAttribute('data-theme');
    if (docTheme === 'light') {
      setTheme('light');
    }
  }, []);

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    document.documentElement.setAttribute('data-theme', nextTheme);
  };

  const email = session?.user?.email || '';
  const initial = email ? email.charAt(0).toUpperCase() : '?';
  const name = email ? email.split('@')[0] : 'User';

  return (
    <aside className={styles.sidebar}>
      <div className={styles.brand}>
        <span className={styles.brandText}>
          Career<span className={styles.brandAccent}>OS</span> AI
        </span>
      </div>

      <nav className={styles.nav}>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href));
          
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`${styles.navLink} ${isActive ? styles.activeNavLink : ''}`}
            >
              <Icon className={styles.navIcon} />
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
