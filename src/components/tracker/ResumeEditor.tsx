'use client';

import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeft, Save, Printer, Eye, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { renderMarkdown } from '@/lib/markdown';
import { useToast } from '../ui/ToastProvider';
import Button from '../ui/Button';
import styles from './ResumeEditor.module.css';

interface ResumeEditorProps {
  resumeId: string;
}

interface ApplicationOption {
  id: string;
  jobTitle: string;
  company: { name: string };
}

interface AnalysisReport {
  id: string;
  matchScore: number;
  missingKeywords: string[];
  suggestions: string;
  createdAt: string;
}

export default function ResumeEditor({ resumeId }: ResumeEditorProps) {
  const { toast } = useToast();
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [html, setHtml] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'unsaved'>('saved');

  // Tabs: 'preview' | 'ai'
  const [activeTab, setActiveTab] = useState<'preview' | 'ai'>('preview');

  // AI states
  const [applications, setApplications] = useState<ApplicationOption[]>([]);
  const [selectedAppId, setSelectedAppId] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [report, setReport] = useState<AnalysisReport | null>(null);
  const [reportHtml, setReportHtml] = useState('');

  const router = useRouter();
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Fetch initial resume data
  useEffect(() => {
    const loadResume = async () => {
      try {
        const res = await fetch(`/api/v1/resumes/${resumeId}`);
        const data = await res.json();
        if (res.ok && data.resume) {
          setTitle(data.resume.title);
          setContent(data.resume.content);
        } else {
          toast({ variant: 'error', title: 'Could not open that draft' });
          router.push('/dashboard/resumes');
        }
      } catch (err) {
        console.error(err);
        router.push('/dashboard/resumes');
      }
    };
    loadResume();
  }, [resumeId, router, toast]);

  // Recompile the live preview whenever the draft changes.
  useEffect(() => {
    let cancelled = false;
    void renderMarkdown(content).then((parsed) => {
      if (!cancelled) setHtml(parsed);
    });
    return () => {
      cancelled = true;
    };
  }, [content]);

  // Fetch job applications list for AI dropdown
  useEffect(() => {
    const loadApps = async () => {
      try {
        const res = await fetch('/api/v1/applications');
        const data = await res.json();
        if (res.ok) {
          setApplications(data.applications || []);
        }
      } catch (err) {
        console.error('Error fetching applications:', err);
      }
    };
    loadApps();
  }, []);

  // Model-authored suggestions are untrusted input; renderMarkdown sanitizes them.
  useEffect(() => {
    let cancelled = false;
    void renderMarkdown(report?.suggestions ?? '').then((parsed) => {
      if (!cancelled) setReportHtml(parsed);
    });
    return () => {
      cancelled = true;
    };
  }, [report]);

  // Restore the most recent analysis *for this resume*. The endpoint returns the user's
  // whole history newest-first, so it has to be filtered by resume — otherwise opening one
  // draft would show the score from a different one.
  useEffect(() => {
    const controller = new AbortController();

    void (async () => {
      try {
        const res = await fetch('/api/v1/analyses', { signal: controller.signal });
        if (!res.ok) return;

        const data = await res.json();
        const latest = (data.analyses ?? []).find(
          (entry: { resumeId?: string }) => entry.resumeId === resumeId
        );
        if (latest && !controller.signal.aborted) setReport(latest);
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          console.error('Error fetching analysis history:', err);
        }
      }
    })();

    return () => controller.abort();
  }, [resumeId]);

  // Autosave handler (1s debounce)
  const triggerAutosave = (newTitle: string, newContent: string) => {
    setSaveStatus('unsaved');

    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    saveTimeoutRef.current = setTimeout(async () => {
      setSaveStatus('saving');
      try {
        const res = await fetch(`/api/v1/resumes/${resumeId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: newTitle, content: newContent }),
        });
        if (res.ok) {
          setSaveStatus('saved');
        } else {
          setSaveStatus('unsaved');
        }
      } catch (err) {
        console.error('Autosave failed:', err);
        setSaveStatus('unsaved');
      }
    }, 1000);
  };

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setTitle(val);
    triggerAutosave(val, content);
  };

  const handleContentChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setContent(val);
    triggerAutosave(title, val);
  };

  const handlePrint = () => {
    window.print();
  };

  const handleManualSave = async () => {
    setSaving(true);
    setSaveStatus('saving');
    try {
      const res = await fetch(`/api/v1/resumes/${resumeId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, content }),
      });
      if (res.ok) {
        setSaveStatus('saved');
      } else {
        toast({ variant: 'error', title: 'Could not save', description: 'Your changes are still here — try again.' });
        setSaveStatus('unsaved');
      }
    } catch (err) {
      console.error(err);
      setSaveStatus('unsaved');
    } finally {
      setSaving(false);
    }
  };

  const handleRunAnalysis = async () => {
    if (!selectedAppId) {
      toast({ variant: 'info', title: 'Pick a job to compare against', description: 'Choose a target application first.' });
      return;
    }

    setAnalyzing(true);
    try {
      // Ensure current state is saved before running analysis
      await fetch(`/api/v1/resumes/${resumeId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, content }),
      });
      setSaveStatus('saved');

      const res = await fetch('/api/v1/analyses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resumeId,
          applicationId: selectedAppId,
        }),
      });
      const data = await res.json();
      if (res.ok && data.analysis) {
        setReport(data.analysis);
      } else {
        toast({ variant: 'error', title: 'Could not run the analysis', description: data.error?.message });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setAnalyzing(false);
    }
  };

  const getScoreColor = (score: number) => {
    if (score >= 85) return 'var(--status-success)';
    if (score >= 70) return 'var(--status-warning)';
    return 'var(--status-error)';
  };

  return (
    <div className={styles.container}>
      <div className={styles.topbar}>
        <div className={styles.titleArea}>
          <button className={styles.backBtn} onClick={() => router.push('/dashboard/resumes')}>
            <ArrowLeft size={16} style={{ marginRight: '6px' }} />
            Back to List
          </button>
          <input
            type="text"
            className={styles.titleInput}
            value={title}
            onChange={handleTitleChange}
            placeholder="Untitled Resume"
          />
          <span className={styles.statusIndicator}>
            {saveStatus === 'saved' && 'Saved'}
            {saveStatus === 'saving' && 'Saving...'}
            {saveStatus === 'unsaved' && 'Unsaved changes'}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 'var(--spacing-sm)' }}>
          <Button variant="secondary" size="sm" onClick={handlePrint}>
            <Printer size={16} style={{ marginRight: '6px' }} />
            Print/PDF
          </Button>
          <Button variant="primary" size="sm" onClick={handleManualSave} loading={saving}>
            <Save size={16} style={{ marginRight: '6px' }} />
            Save Now
          </Button>
        </div>
      </div>

      <div className={styles.workspace}>
        <div className={styles.editorPane}>
          <div className={styles.paneHeader}>
            <span>MARKDOWN EDITOR</span>
          </div>
          <textarea
            className={styles.textarea}
            value={content}
            onChange={handleContentChange}
            placeholder="# Your Name..."
          />
        </div>

        <div className={styles.previewPane}>
          <div className={styles.paneHeader}>
            <div className={styles.tabGroup}>
              <button
                className={`${styles.tabBtn} ${activeTab === 'preview' ? styles.activeTabBtn : ''}`}
                onClick={() => setActiveTab('preview')}
              >
                <Eye size={12} style={{ marginRight: '4px', verticalAlign: 'middle' }} />
                ATS PREVIEW
              </button>
              <button
                className={`${styles.tabBtn} ${activeTab === 'ai' ? styles.activeTabBtn : ''}`}
                onClick={() => setActiveTab('ai')}
              >
                <Sparkles size={12} style={{ marginRight: '4px', verticalAlign: 'middle' }} />
                AI ATS REPORT
              </button>
            </div>
          </div>

          {activeTab === 'preview' ? (
            <div className={styles.previewScroll}>
              <div
                className={styles.previewDoc}
                dangerouslySetInnerHTML={{ __html: html }}
              />
            </div>
          ) : (
            <div className={styles.aiPanel}>
              <div className={styles.aiHeader}>
                <div style={{ fontSize: 'var(--font-size-xs)', fontWeight: 600, color: 'var(--text-secondary)' }}>
                  ATS Match Optimization
                </div>
                <div className={styles.aiSelectRow}>
                  <select
                    className={styles.aiSelect}
                    value={selectedAppId}
                    onChange={(e) => setSelectedAppId(e.target.value)}
                  >
                    <option value="">Select a target application...</option>
                    {applications.map((app) => (
                      <option key={app.id} value={app.id}>
                        {app.jobTitle} at {app.company.name}
                      </option>
                    ))}
                  </select>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleRunAnalysis}
                    loading={analyzing}
                    disabled={!selectedAppId}
                  >
                    Scan Match
                  </Button>
                </div>
              </div>

              {report ? (
                <div className={styles.reportContainer}>
                  <div className={styles.scoreRow}>
                    <div
                      className={styles.scoreMeter}
                      style={{ backgroundColor: getScoreColor(report.matchScore) }}
                    >
                      {report.matchScore}%
                    </div>
                    <div className={styles.scoreText}>
                      <span className={styles.scoreLabel}>ATS Match Score</span>
                      <span className={styles.scoreDesc}>
                        A higher match score increases your landing rates in automated ATS tracking systems.
                      </span>
                    </div>
                  </div>

                  {report.missingKeywords && report.missingKeywords.length > 0 && (
                    <div className={styles.keywordsGroup}>
                      <span style={{ fontSize: 'var(--font-size-xs)', fontWeight: 600, color: 'var(--text-secondary)' }}>
                        Identified Missing Keywords / Skills
                      </span>
                      <div className={styles.keywordTags}>
                        {report.missingKeywords.map((tag, i) => (
                          <span key={i} className={styles.keywordTag}>
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div
                    className={styles.suggestionsSection}
                    dangerouslySetInnerHTML={{ __html: reportHtml }}
                  />
                </div>
              ) : (
                <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 'var(--spacing-lg)' }}>
                  Select an active job application and click Scan Match to analyze keyword gaps and retrieve tailer recommendations.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
