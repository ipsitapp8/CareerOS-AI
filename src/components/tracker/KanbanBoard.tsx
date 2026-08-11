'use client';

import React, { useState } from 'react';
import { LayoutGrid, List, Plus, Search, ClipboardPaste } from 'lucide-react';
import { Application, PipelineStage, PIPELINE_STAGES } from '../../types';
import { useApiResource } from '@/hooks/useApiResource';
import KanbanColumn from './KanbanColumn';
import ListView from './ListView';
import ApplicationModal from './ApplicationModal';
import PasteJobModal from './PasteJobModal';
import JobIntelPanel from './JobIntelPanel';
import Button from '../ui/Button';
import Input from '../ui/Input';
import ErrorBanner from '../ui/ErrorBanner';
import DemoDataPanel from './DemoDataPanel';
import { useUndoableDelete } from '@/hooks/useUndoableDelete';
import { useToast } from '../ui/ToastProvider';
import styles from './KanbanBoard.module.css';

/** Stable identity, so the hook's fallback reference doesn't change between renders. */
const EMPTY_APPLICATIONS: Application[] = [];

export default function KanbanBoard() {
  const {
    data: applications,
    setData: setApplications,
    loading,
    error,
    refresh: refreshApplications,
  } = useApiResource<Application[]>(
    '/api/v1/applications',
    (payload) => (payload as { applications?: Application[] }).applications ?? [],
    EMPTY_APPLICATIONS
  );

  const { toast } = useToast();
  const [demoError, setDemoError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [view, setView] = useState<'board' | 'list'>('board');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPasteOpen, setIsPasteOpen] = useState(false);
  const [selectedApp, setSelectedApp] = useState<Application | undefined>(undefined);
  /** The application whose keyword-gap and cover-letter panel is open, if any. */
  const [intelApp, setIntelApp] = useState<Application | null>(null);

  // Filter applications by search query
  const filteredApps = applications.filter((app) => {
    const query = searchQuery.toLowerCase().trim();
    if (!query) return true;
    return (
      app.jobTitle.toLowerCase().includes(query) ||
      app.company.name.toLowerCase().includes(query) ||
      (app.salaryRange && app.salaryRange.toLowerCase().includes(query)) ||
      (app.referralInfo && app.referralInfo.toLowerCase().includes(query))
    );
  });

  // Handle HTML5 drag start
  const handleDragStart = (e: React.DragEvent, app: Application) => {
    e.dataTransfer.setData('text/plain', app.id);
    e.dataTransfer.effectAllowed = 'move';
  };

  // Handle HTML5 drop card into column
  const handleDropCard = async (e: React.DragEvent, targetStage: PipelineStage) => {
    const appId = e.dataTransfer.getData('text/plain');
    if (!appId) return;

    const originalApps = [...applications];
    const appToMove = applications.find((app) => app.id === appId);
    if (!appToMove || appToMove.stage === targetStage) return;

    // Optimistic UI update
    const updatedApps = applications.map((app) => {
      if (app.id === appId) {
        return { ...app, stage: targetStage };
      }
      return app;
    });
    setApplications(updatedApps);

    try {
      const res = await fetch(`/api/v1/applications/${appId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stage: targetStage }),
      });

      if (!res.ok) {
        // Rollback on failure, and say so — a card silently snapping back is baffling.
        setApplications(originalApps);
        toast({
          variant: 'error',
          title: 'Could not move that application',
          description: 'The card has been put back where it was.',
        });
      }
    } catch (error) {
      setApplications(originalApps);
      console.error('Network error during card move:', error);
      toast({
        variant: 'error',
        title: 'Network error',
        description: 'The card has been put back where it was.',
      });
    }
  };

  const deleteApplication = useUndoableDelete<Application>({
    url: (app) => `/api/v1/applications/${app.id}`,
    onRemove: (app) => setApplications((current) => current.filter((a) => a.id !== app.id)),
    onRestore: (app) => setApplications((current) => [...current, app]),
    describe: (app) => `Deleted ${app.jobTitle} at ${app.company.name}`,
  });

  const handleDeleteCard = (appId: string) => {
    const target = applications.find((app) => app.id === appId);
    if (target) deleteApplication(target);
  };

  // Open modal for editing card
  const handleEditCard = (app: Application) => {
    setSelectedApp(app);
    setIsModalOpen(true);
  };

  // Open modal for creating card
  const handleCreateCard = () => {
    setSelectedApp(undefined);
    setIsModalOpen(true);
  };

  // Save changes handler (invoked by the modal)
  const handleSaveApp = (savedApp: Application) => {
    const exists = applications.some((app) => app.id === savedApp.id);
    if (exists) {
      setApplications(applications.map((app) => (app.id === savedApp.id ? savedApp : app)));
    } else {
      setApplications([...applications, savedApp]);
    }
  };

  if (loading) {
    return (
      <div className={styles.container}>
        <div className={styles.toolbar}>
          <div className={styles.leftSection}>
            <div className={styles.skeletonHeader} style={{ width: '200px' }} />
          </div>
        </div>
        <div className={styles.skeletonBoard}>
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className={styles.skeletonColumn}>
              <div className={styles.skeletonHeader} />
              <div className={styles.skeletonCard} />
              <div className={styles.skeletonCard} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <ErrorBanner message={error ?? demoError} onRetry={refreshApplications} />

      <DemoDataPanel
        isEmpty={applications.length === 0}
        onChanged={refreshApplications}
        onError={setDemoError}
      />

      <div className={styles.toolbar}>
        <div className={styles.leftSection}>
          <div className={styles.searchWrapper}>
            <Search size={16} className={styles.searchIcon} />
            <Input
              type="text"
              placeholder="Search applications, companies, or salary ranges..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={styles.searchInput}
            />
          </div>
        </div>

        <div className={styles.rightSection}>
          <div className={styles.viewToggle}>
            <button
              onClick={() => setView('board')}
              className={`${styles.toggleBtn} ${view === 'board' ? styles.activeToggle : ''}`}
              title="Board view"
            >
              <LayoutGrid size={14} />
              <span>Board</span>
            </button>
            <button
              onClick={() => setView('list')}
              className={`${styles.toggleBtn} ${view === 'list' ? styles.activeToggle : ''}`}
              title="List view"
            >
              <List size={14} />
              <span>List</span>
            </button>
          </div>

          <Button variant="secondary" size="sm" onClick={handleCreateCard}>
            <Plus size={16} style={{ marginRight: '6px' }} />
            Add Application
          </Button>

          <Button variant="primary" size="sm" onClick={() => setIsPasteOpen(true)}>
            <ClipboardPaste size={16} style={{ marginRight: '6px' }} />
            Paste Job Description
          </Button>
        </div>
      </div>

      {view === 'board' ? (
        <div className={styles.board}>
          {PIPELINE_STAGES.map((stage) => (
            <KanbanColumn
              key={stage.key}
              stageKey={stage.key}
              label={stage.label}
              color={stage.color}
              applications={filteredApps.filter((app) => app.stage === stage.key)}
              onEdit={handleEditCard}
              onDelete={handleDeleteCard}
              onIntel={setIntelApp}
              onDragStart={handleDragStart}
              onDropCard={handleDropCard}
            />
          ))}
        </div>
      ) : (
        <ListView
          applications={filteredApps}
          onEdit={handleEditCard}
          onDelete={handleDeleteCard}
          onIntel={setIntelApp}
        />
      )}

      {isPasteOpen && (
        <PasteJobModal
          onClose={() => setIsPasteOpen(false)}
          onCreated={(application) => setApplications((current) => [...current, application])}
        />
      )}

      {intelApp && (
        <JobIntelPanel application={intelApp} onClose={() => setIntelApp(null)} />
      )}

      {isModalOpen && (
        <ApplicationModal
          // Remounts the form when a different application is opened, so its fields
          // re-seed from props instead of needing a prop-to-state sync effect.
          key={selectedApp?.id ?? 'new'}
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onSave={handleSaveApp}
          application={selectedApp}
        />
      )}
    </div>
  );
}
export { KanbanBoard };
