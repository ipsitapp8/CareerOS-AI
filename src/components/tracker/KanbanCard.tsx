'use client';

import React from 'react';
import Link from 'next/link';
import { Pencil, Trash2, Sparkles } from 'lucide-react';
import { Application } from '../../types';
import styles from './KanbanCard.module.css';

interface KanbanCardProps {
  application: Application;
  onEdit: (app: Application) => void;
  onDelete: (id: string) => void;
  onIntel: (app: Application) => void;
  onDragStart: (e: React.DragEvent, app: Application) => void;
}

export default function KanbanCard({
  application,
  onEdit,
  onDelete,
  onIntel,
  onDragStart,
}: KanbanCardProps) {
  return (
    <div
      className={styles.card}
      draggable
      onDragStart={(e) => onDragStart(e, application)}
      role="listitem"
      aria-label={`${application.jobTitle} at ${application.company.name}`}
    >
      <div className={styles.header}>
        <span className={styles.title}>{application.jobTitle}</span>
        <div className={styles.actions}>
          <button
            className={styles.actionBtn}
            onClick={(e) => { e.stopPropagation(); onIntel(application); }}
            aria-label={`Keyword gap and cover letter for ${application.jobTitle}`}
            title="Keyword gap & cover letter"
          >
            <Sparkles size={14} />
          </button>
          <button
            className={styles.actionBtn}
            onClick={(e) => { e.stopPropagation(); onEdit(application); }}
            aria-label={`Edit ${application.jobTitle}`}
          >
            <Pencil size={14} />
          </button>
          <button
            className={`${styles.actionBtn} ${styles.deleteBtn}`}
            onClick={(e) => { e.stopPropagation(); onDelete(application.id); }}
            aria-label={`Delete ${application.jobTitle}`}
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      <div className={styles.company}>
        <Link href={`/dashboard/companies/${application.company.id}`} className={styles.companyLink}>
          {application.company.name}
        </Link>
      </div>

      <div className={styles.meta}>
        {application.salaryRange && (
          <span className={styles.tag}>{application.salaryRange}</span>
        )}
        {application.targetDate && (
          <span className={styles.tag}>
            {new Date(application.targetDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
          </span>
        )}
      </div>
    </div>
  );
}
