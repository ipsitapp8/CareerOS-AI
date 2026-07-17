'use client';

import React, { useState, useEffect } from 'react';
import { X, Upload } from 'lucide-react';
import Button from '../ui/Button';
import Input from '../ui/Input';
import styles from './ApplicationModal.module.css';

interface DocumentUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: () => void;
}

export default function DocumentUploadModal({
  isOpen,
  onClose,
  onSave,
}: DocumentUploadModalProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<'resume' | 'cover_letter' | 'offer_letter' | 'transcript' | 'other'>('other');
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) {
      setError('');
      // Check size (10MB)
      if (selected.size > 10 * 1024 * 1024) {
        setError('File size must be under 10MB.');
        return;
      }

      // Check extension
      const allowedExtensions = ['pdf', 'docx', 'doc', 'txt', 'jpg', 'jpeg', 'png'];
      const ext = selected.name.split('.').pop()?.toLowerCase() ?? '';
      if (!allowedExtensions.includes(ext)) {
        setError('Unsupported format. Allowed formats: PDF, DOCX, DOC, TXT, JPG, PNG.');
        return;
      }

      setFile(selected);
      // Auto-populate title if empty
      if (!title) {
        // Strip extension
        const nameWithoutExt = selected.name.substring(0, selected.name.lastIndexOf('.')) || selected.name;
        setTitle(nameWithoutExt);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setError('Please select a valid file to upload.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('File size must be under 10MB.');
      return;
    }
    if (!title.trim()) {
      setError('Please enter a document title.');
      return;
    }


    setLoading(true);
    setError('');

    const formData = new FormData();
    formData.append('file', file);
    formData.append('title', title);
    formData.append('category', category);

    try {
      const res = await fetch('/api/v1/documents', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (res.ok) {
        onSave();
        onClose();
      } else {
        setError(data.error?.message || 'Failed to upload document.');
      }
    } catch (err) {
      console.error('Upload document error:', err);
      setError('A connection error occurred.');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className={styles.backdrop} onClick={onClose} role="dialog" aria-modal="true">
      <div className={styles.dialog} onClick={(e) => e.stopPropagation()}>
        <header className={styles.header}>
          <h2 className={styles.title}>Upload Document</h2>
          <button className={styles.closeBtn} onClick={onClose} aria-label="Close dialog">
            <X size={18} />
          </button>
        </header>

        <form onSubmit={handleSubmit}>
          <div className={styles.body}>
            {error && (
              <div style={{ color: 'var(--status-error)', fontSize: 'var(--font-size-xs)' }}>
                {error}
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-sm)' }}>
              <label className={styles.selectLabel}>File *</label>
              <div style={{
                border: '2px dashed var(--border-primary)',
                borderRadius: 'var(--radius-md)',
                padding: 'var(--spacing-lg)',
                textAlign: 'center',
                cursor: 'pointer',
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'var(--bg-tertiary)',
                minHeight: '120px'
              }}>
                <input
                  type="file"
                  accept=".pdf,.docx,.doc,.txt,.jpg,.jpeg,.png"
                  onChange={handleFileChange}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    opacity: 0,
                    cursor: 'pointer'
                  }}
                  disabled={loading}
                />
                <Upload size={24} style={{ color: 'var(--text-muted)', marginBottom: '8px' }} />
                {file ? (
                  <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-primary)', fontWeight: 500 }}>
                    {file.name} ({Math.round(file.size / 1024)} KB)
                  </span>
                ) : (
                  <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)' }}>
                    Drag and drop or click to select a file
                  </span>
                )}
              </div>
            </div>

            <Input
              label="Document Title *"
              type="text"
              placeholder="e.g. My Updated Resume"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={loading}
              required
            />

            <div className={styles.selectGroup}>
              <label className={styles.selectLabel}>Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as typeof category)}
                className={styles.select}
                disabled={loading}
              >
                <option value="resume">Resume</option>
                <option value="cover_letter">Cover Letter</option>
                <option value="offer_letter">Offer Letter</option>
                <option value="transcript">Transcript</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <footer className={styles.footer}>
            <Button variant="secondary" size="sm" onClick={onClose} disabled={loading} type="button">
              Cancel
            </Button>
            <Button variant="primary" size="sm" loading={loading} type="submit">
              Upload
            </Button>
          </footer>
        </form>
      </div>
    </div>
  );
}
