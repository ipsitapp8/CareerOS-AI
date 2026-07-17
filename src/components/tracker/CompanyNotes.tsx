'use client';

import React, { useState, useEffect, useRef } from 'react';
import styles from './CompanyNotes.module.css';

interface CompanyNotesProps {
  companyId: string;
  initialNotes: string;
}

type SaveStatus = 'idle' | 'unsaved' | 'saving' | 'saved' | 'error';

export default function CompanyNotes({ companyId, initialNotes }: CompanyNotesProps) {
  const [notes, setNotes] = useState(initialNotes);
  const [status, setStatus] = useState<SaveStatus>('idle');
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const isFirstMount = useRef(true);

  // Clear timeout on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  // Update local notes if initialNotes changes from parent fetch
  useEffect(() => {
    if (initialNotes !== notes && isFirstMount.current) {
      setNotes(initialNotes);
      isFirstMount.current = false;
    }
  }, [initialNotes]);

  const saveNotes = async (text: string) => {
    setStatus('saving');
    try {
      const res = await fetch(`/api/v1/companies/${companyId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: text }),
      });

      if (res.ok) {
        setStatus('saved');
        // Clear saved status indicator back to idle after 3s
        setTimeout(() => setStatus('idle'), 3000);
      } else {
        setStatus('error');
      }
    } catch (err) {
      console.error('Autosave notes error:', err);
      setStatus('error');
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setNotes(val);
    setStatus('unsaved');

    // Debounce save action
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      saveNotes(val);
    }, 1000);
  };

  return (
    <div className={styles.container}>
      <div className={styles.notesHeader}>
        <span className={styles.label}>Company Notebook</span>
        <span className={`${styles.status} ${styles[status]}`}>
          {status === 'unsaved' && 'Unsaved changes'}
          {status === 'saving' && 'Saving...'}
          {status === 'saved' && 'Saved'}
          {status === 'error' && 'Failed to save notes'}
        </span>
      </div>
      <textarea
        className={styles.textarea}
        placeholder="Type company notes here... Spoke to recruiter, target salary targets, phone screen feedback log, etc. (Supports Markdown)"
        value={notes}
        onChange={handleChange}
      />
    </div>
  );
}
export { CompanyNotes };
