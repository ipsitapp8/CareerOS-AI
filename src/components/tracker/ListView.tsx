'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Pencil, Trash2, ArrowUpDown, ExternalLink, Sparkles } from 'lucide-react';
import { Application, PIPELINE_STAGES } from '../../types';
import EmptyState from '../ui/EmptyState';
import styles from './ListView.module.css';

interface ListViewProps {
  applications: Application[];
  onEdit: (app: Application) => void;
  onDelete: (id: string) => void;
  onIntel: (app: Application) => void;
}

type SortField = 'jobTitle' | 'company' | 'stage' | 'targetDate' | 'salaryRange';

export default function ListView({ applications, onEdit, onDelete, onIntel }: ListViewProps) {
  const [sortField, setSortField] = useState<SortField>('targetDate');
  const [sortAsc, setSortAsc] = useState(false);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  const sortedApps = [...applications].sort((a, b) => {
    let valA: string = '';
    let valB: string = '';

    if (sortField === 'company') {
      valA = a.company.name.toLowerCase();
      valB = b.company.name.toLowerCase();
    } else if (sortField === 'jobTitle') {
      valA = a.jobTitle.toLowerCase();
      valB = b.jobTitle.toLowerCase();
    } else if (sortField === 'stage') {
      valA = a.stage.toLowerCase();
      valB = b.stage.toLowerCase();
    } else if (sortField === 'targetDate') {
      valA = a.targetDate || '9999-12-31';
      valB = b.targetDate || '9999-12-31';
    } else if (sortField === 'salaryRange') {
      valA = a.salaryRange || '';
      valB = b.salaryRange || '';
    }

    if (valA < valB) return sortAsc ? -1 : 1;
    if (valA > valB) return sortAsc ? 1 : -1;
    return 0;
  });

  if (applications.length === 0) {
    return (
      <EmptyState
        title="No applications found"
        description="Try adjusting your search criteria or add a new job application."
      />
    );
  }

  return (
    <div className={styles.container}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th className={styles.th} onClick={() => handleSort('jobTitle')}>
              Job Title <ArrowUpDown size={12} style={{ marginLeft: '4px' }} />
            </th>
            <th className={styles.th} onClick={() => handleSort('company')}>
              Company <ArrowUpDown size={12} style={{ marginLeft: '4px' }} />
            </th>
            <th className={styles.th} onClick={() => handleSort('stage')}>
              Stage <ArrowUpDown size={12} style={{ marginLeft: '4px' }} />
            </th>
            <th className={styles.th} onClick={() => handleSort('salaryRange')}>
              Salary Range <ArrowUpDown size={12} style={{ marginLeft: '4px' }} />
            </th>
            <th className={styles.th} onClick={() => handleSort('targetDate')}>
              Target Date <ArrowUpDown size={12} style={{ marginLeft: '4px' }} />
            </th>
            <th className={styles.th}>Link</th>
            <th className={styles.th}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {sortedApps.map((app) => {
            const stageConfig = PIPELINE_STAGES.find((s) => s.key === app.stage);
            return (
              <tr key={app.id} className={styles.row}>
                <td className={styles.td} style={{ fontWeight: 600 }}>{app.jobTitle}</td>
                <td className={styles.td}>
                  <Link href={`/dashboard/companies/${app.company.id}`} className={styles.link}>
                    {app.company.name}
                  </Link>
                </td>
                <td className={styles.td}>
                  <div className={styles.stageBadge}>
                    <span
                      className={styles.stageDot}
                      style={{ backgroundColor: stageConfig?.color }}
                    />
                    <span>{stageConfig?.label}</span>
                  </div>
                </td>
                <td className={styles.td}>{app.salaryRange || '—'}</td>
                <td className={styles.td}>
                  {app.targetDate
                    ? new Date(app.targetDate).toLocaleDateString('en-US', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })
                    : '—'}
                </td>
                <td className={styles.td}>
                  {app.jobUrl ? (
                    <a href={app.jobUrl} target="_blank" rel="noopener noreferrer" className={styles.link} title="Open job page">
                      <ExternalLink size={14} />
                    </a>
                  ) : (
                    '—'
                  )}
                </td>
                <td className={styles.td}>
                  <div className={styles.actions}>
                    <button
                      className={styles.actionBtn}
                      onClick={() => onIntel(app)}
                      aria-label="Keyword gap and cover letter"
                      title="Keyword gap & cover letter"
                    >
                      <Sparkles size={14} />
                    </button>
                    <button
                      className={styles.actionBtn}
                      onClick={() => onEdit(app)}
                      aria-label="Edit application"
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      className={`${styles.actionBtn} ${styles.deleteBtn}`}
                      onClick={() => onDelete(app.id)}
                      aria-label="Delete application"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
export { ListView };
