'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createPortal } from 'react-dom';
import {
  LayoutDashboard,
  Building2,
  ClipboardCheck,
  CalendarDays,
  FileText,
  MessageSquare,
  Sparkles,
  BarChart3,
  FileSearch,
  Search,
  Briefcase,
  Sun,
  Moon,
  type LucideIcon,
} from 'lucide-react';
import { useApiResource } from '@/hooks/useApiResource';
import { useIsClient } from '@/hooks/useIsClient';
import { useTheme } from '@/hooks/useTheme';
import styles from './CommandPalette.module.css';

/**
 * Global command palette, opened with Ctrl+K / ⌘K.
 *
 * Two things are searchable from one input: the app's own pages, and the user's
 * applications. That second half is what makes it worth having — with fifty rows on the
 * board, finding one by name beats scrolling for it, and the pipeline is the thing people
 * actually look for.
 *
 * The application list is fetched once when the palette first opens, not on every keystroke:
 * a job pipeline is small enough to filter in memory, and a request per character would be
 * both slower and pointless.
 */

interface Command {
  id: string;
  label: string;
  hint?: string;
  icon: LucideIcon;
  group: string;
  run: () => void;
}

interface ApplicationSummary {
  id: string;
  jobTitle: string;
  stage: string;
  company: { id: string; name: string };
}

const EMPTY_APPLICATIONS: ApplicationSummary[] = [];

const PAGES: { label: string; href: string; icon: LucideIcon }[] = [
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

/**
 * Subsequence match, the behaviour people expect from a palette: "rs" finds "Resume
 * Studio". A plain `includes` would not, and full fuzzy scoring is more machinery than a
 * list this size justifies.
 */
function matches(query: string, target: string): boolean {
  if (!query) return true;

  const needle = query.toLowerCase().replace(/\s+/g, '');
  const haystack = target.toLowerCase();

  let cursor = 0;
  for (const character of needle) {
    cursor = haystack.indexOf(character, cursor);
    if (cursor === -1) return false;
    cursor += 1;
  }
  return true;
}

export default function CommandPalette() {
  const router = useRouter();
  const mounted = useIsClient();
  const [theme, toggleTheme] = useTheme();

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // `null` until first opened, which keeps the palette off the dashboard's initial load.
  const { data: applications } = useApiResource<ApplicationSummary[]>(
    open ? '/api/v1/applications' : null,
    (payload) => (payload as { applications?: ApplicationSummary[] }).applications ?? [],
    EMPTY_APPLICATIONS
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen((current) => !current);
      }
      if (event.key === 'Escape') setOpen(false);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    setQuery('');
    setActiveIndex(0);
  }, []);

  const go = useCallback(
    (href: string) => {
      router.push(href);
      close();
    },
    [router, close]
  );

  const commands = useMemo<Command[]>(() => {
    const navigation: Command[] = PAGES.map((page) => ({
      id: `page:${page.href}`,
      label: page.label,
      icon: page.icon,
      group: 'Go to',
      run: () => go(page.href),
    }));

    const actions: Command[] = [
      {
        id: 'action:new-resume',
        label: 'Build a resume with AI',
        hint: 'Resume Studio',
        icon: Sparkles,
        group: 'Actions',
        run: () => go('/dashboard/resumes'),
      },
      {
        id: 'action:paste-job',
        label: 'Add an application',
        hint: 'Job Tracker',
        icon: Briefcase,
        group: 'Actions',
        run: () => go('/dashboard'),
      },
      {
        id: 'action:mock-interview',
        label: 'Start a mock interview',
        hint: 'Interview Prep',
        icon: ClipboardCheck,
        group: 'Actions',
        run: () => go('/dashboard/prep'),
      },
      {
        id: 'action:theme',
        label: theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
        icon: theme === 'dark' ? Sun : Moon,
        group: 'Actions',
        run: () => {
          toggleTheme();
          close();
        },
      },
    ];

    const pipeline: Command[] = applications.map((application) => ({
      id: `app:${application.id}`,
      label: `${application.jobTitle} — ${application.company.name}`,
      hint: application.stage,
      icon: Briefcase,
      group: 'Your pipeline',
      run: () => go(`/dashboard/companies/${application.company.id}`),
    }));

    return [...navigation, ...actions, ...pipeline];
  }, [applications, go, theme, toggleTheme, close]);

  const results = useMemo(
    () => commands.filter((command) => matches(query, `${command.label} ${command.group}`)),
    [commands, query]
  );

  // A shrinking result set can leave the highlight past the end of the list.
  const selectedIndex = Math.min(activeIndex, Math.max(0, results.length - 1));

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((current) => (current + 1) % Math.max(1, results.length));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((current) => (current - 1 + results.length) % Math.max(1, results.length));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      results[selectedIndex]?.run();
    }
  };

  // Keeps the highlighted row in view when navigating with the arrow keys.
  useEffect(() => {
    listRef.current
      ?.querySelector('[data-active="true"]')
      ?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex, results.length]);

  if (!mounted || !open) return null;

  let lastGroup = '';

  return createPortal(
    <div className={styles.backdrop} onClick={close} role="presentation">
      <div
        className={styles.palette}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
      >
        <div className={styles.inputRow}>
          <Search size={16} className={styles.searchIcon} aria-hidden="true" />
          <input
            ref={inputRef}
            autoFocus
            className={styles.input}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Search pages, actions and applications…"
            aria-label="Search commands"
            // The listbox below is driven by arrow keys, so browser autocomplete would fight it.
            autoComplete="off"
          />
          <kbd className={styles.kbd}>Esc</kbd>
        </div>

        <div className={styles.results} ref={listRef} role="listbox" aria-label="Results">
          {results.length === 0 ? (
            <p className={styles.empty}>No matches for “{query}”.</p>
          ) : (
            results.map((command, index) => {
              const Icon = command.icon;
              const showGroup = command.group !== lastGroup;
              lastGroup = command.group;

              return (
                <React.Fragment key={command.id}>
                  {showGroup && <p className={styles.group}>{command.group}</p>}
                  <button
                    type="button"
                    role="option"
                    aria-selected={index === selectedIndex}
                    data-active={index === selectedIndex}
                    className={`${styles.result} ${index === selectedIndex ? styles.resultActive : ''}`}
                    onClick={command.run}
                    onMouseEnter={() => setActiveIndex(index)}
                  >
                    <Icon size={15} className={styles.resultIcon} aria-hidden="true" />
                    <span className={styles.resultLabel}>{command.label}</span>
                    {command.hint && <span className={styles.resultHint}>{command.hint}</span>}
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
