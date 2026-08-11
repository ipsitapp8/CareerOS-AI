'use client';

import React, { useState } from 'react';
import { Application, PipelineStage } from '../../types';
import KanbanCard from './KanbanCard';
import EmptyState from '../ui/EmptyState';
import styles from './KanbanColumn.module.css';

interface KanbanColumnProps {
  stageKey: PipelineStage;
  label: string;
  color: string;
  applications: Application[];
  onEdit: (app: Application) => void;
  onDelete: (id: string) => void;
  onIntel: (app: Application) => void;
  onDragStart: (e: React.DragEvent, app: Application) => void;
  onDropCard: (e: React.DragEvent, targetStage: PipelineStage) => void;
}

export default function KanbanColumn({
  stageKey,
  label,
  color,
  applications,
  onEdit,
  onDelete,
  onIntel,
  onDragStart,
  onDropCard,
}: KanbanColumnProps) {
  const [isDragOver, setIsDragOver] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    onDropCard(e, stageKey);
  };

  return (
    <div className={styles.column} role="list" aria-label={`${label} stage`}>
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <span className={styles.dot} style={{ backgroundColor: color }} />
          <span className={styles.label}>{label}</span>
        </div>
        <span className={styles.count}>{applications.length}</span>
      </div>

      <div
        className={`${styles.cards} ${isDragOver ? styles.dragOver : ''}`}
        onDragOver={handleDragOver}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {applications.length === 0 ? (
          <EmptyState
            title=""
            description="Drag applications here"
            icon={<span style={{ display: 'none' }} />}
          />
        ) : (
          applications.map((app) => (
            <KanbanCard
              key={app.id}
              application={app}
              onEdit={onEdit}
              onDelete={onDelete}
              onIntel={onIntel}
              onDragStart={onDragStart}
            />
          ))
        )}
      </div>
    </div>
  );
}
export { KanbanColumn };
