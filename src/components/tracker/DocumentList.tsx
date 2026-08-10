'use client';

import React, { useState } from 'react';
import { Plus, Download, Trash2, FileText } from 'lucide-react';
import Button from '../ui/Button';
import EmptyState from '../ui/EmptyState';
import ErrorBanner from '../ui/ErrorBanner';
import DocumentUploadModal from './DocumentUploadModal';
import { useApiResource } from '@/hooks/useApiResource';
import { useUndoableDelete } from '@/hooks/useUndoableDelete';
import { useDialog } from '../ui/DialogProvider';
import styles from './DocumentList.module.css';

export interface DocumentItem {
  id: string;
  title: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  category: 'resume' | 'cover_letter' | 'offer_letter' | 'transcript' | 'other';
  createdAt: string;
  updatedAt: string;
}

type CategoryFilter = 'all' | 'resume' | 'cover_letter' | 'offer_letter' | 'transcript' | 'other';

const EMPTY_DOCUMENTS: DocumentItem[] = [];

export default function DocumentList() {
  const { confirm } = useDialog();
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);

  const {
    data: documents,
    setData: setDocuments,
    loading,
    error,
    refresh: fetchDocuments,
  } = useApiResource<DocumentItem[]>(
    '/api/v1/documents',
    (payload) => (payload as { documents?: DocumentItem[] }).documents ?? [],
    EMPTY_DOCUMENTS
  );

  const filteredDocs = documents.filter((d) =>
    filter === 'all' ? true : d.category === filter
  );

  // Deleting also removes the stored file, so this one asks first rather than relying on
  // the undo window alone.
  const deleteDocument = useUndoableDelete<DocumentItem>({
    url: (doc) => `/api/v1/documents/${doc.id}`,
    onRemove: (doc) => setDocuments((current) => current.filter((d) => d.id !== doc.id)),
    onRestore: (doc) => setDocuments((current) => [doc, ...current]),
    describe: (doc) => `Deleted "${doc.title}"`,
  });

  const handleDelete = async (doc: DocumentItem) => {
    const ok = await confirm({
      title: 'Delete this document?',
      body: `"${doc.title}" and its uploaded file will be removed. You'll have a few seconds to undo.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (ok) deleteDocument(doc);
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const getCategoryLabel = (cat: string) => {
    return cat.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  };

  if (loading) {
    return (
      <div className={styles.container}>
        <div style={{ display: 'flex', justifyContent: 'center', padding: 'var(--spacing-xl)' }}>
          <div style={{ width: 28, height: 28, border: '2px solid var(--border-primary)', borderTopColor: 'var(--text-accent)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
        </div>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <ErrorBanner message={error} onRetry={fetchDocuments} />

      <div className={styles.toolbar}>
        <div style={{ display: 'flex', gap: 'var(--spacing-sm)', overflowX: 'auto', paddingBottom: '4px' }}>
          {(['all', 'resume', 'cover_letter', 'offer_letter', 'transcript', 'other'] as CategoryFilter[]).map((cat) => (
            <button
              key={cat}
              onClick={() => setFilter(cat)}
              style={{
                padding: 'var(--spacing-xs) var(--spacing-md)',
                fontSize: 'var(--font-size-xs)',
                fontWeight: 500,
                color: filter === cat ? 'var(--text-primary)' : 'var(--text-secondary)',
                backgroundColor: filter === cat ? 'var(--bg-tertiary)' : 'transparent',
                border: '1px solid var(--border-primary)',
                borderRadius: 'var(--radius-full)',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                whiteSpace: 'nowrap'
              }}
            >
              {cat === 'all' ? 'All Documents' : getCategoryLabel(cat)}
            </button>
          ))}
        </div>

        <Button variant="primary" size="sm" onClick={() => setIsModalOpen(true)}>
          <Plus size={16} style={{ marginRight: '6px' }} />
          Add Document
        </Button>
      </div>

      {filteredDocs.length === 0 ? (
        <EmptyState
          title={filter === 'all' ? 'No documents' : `No documents in category "${getCategoryLabel(filter)}"`}
          description="Upload resumes, cover letters, transcripts, or other documents to keep them handy during your search."
          icon={<FileText size={32} />}
        />
      ) : (
        <div className={styles.list}>
          {filteredDocs.map((doc) => (
            <div key={doc.id} className={styles.card}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--spacing-sm)' }}>
                <div style={{
                  padding: 'var(--spacing-xs)',
                  backgroundColor: 'var(--bg-tertiary)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-accent)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <FileText size={20} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
                  <span className={styles.title} title={doc.title}>{doc.title}</span>
                  <span className={styles.meta} style={{ fontSize: '10px' }}>{doc.fileName}</span>
                  <span className={styles.meta}>{formatSize(doc.fileSize)}</span>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'var(--spacing-sm)' }}>
                <span style={{
                  fontSize: '9px',
                  fontWeight: 600,
                  backgroundColor: 'var(--bg-tertiary)',
                  color: 'var(--text-secondary)',
                  padding: '2px 6px',
                  borderRadius: 'var(--radius-sm)',
                  textTransform: 'capitalize'
                }}>
                  {getCategoryLabel(doc.category)}
                </span>

                <div className={styles.actions}>
                  <a
                    href={`/api/v1/documents/${doc.id}`}
                    download
                    className={styles.actionBtn}
                    title="Download File"
                  >
                    <Download size={14} />
                  </a>
                  <button
                    onClick={() => handleDelete(doc)}
                    className={`${styles.actionBtn} ${styles.deleteBtn}`}
                    title="Delete File"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {isModalOpen && (
        <DocumentUploadModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onSave={fetchDocuments}
        />
      )}
    </div>
  );
}
