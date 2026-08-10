'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Send, Trash2, Sparkles } from 'lucide-react';
import { renderMarkdown } from '@/lib/markdown';
import { useToast } from '../ui/ToastProvider';
import { useDialog } from '../ui/DialogProvider';
import Button from '../ui/Button';
import styles from './CoachPanel.module.css';

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  message: string;
  createdAt: string;
}

interface ApplicationOption {
  id: string;
  jobTitle: string;
  company: { name: string };
}

interface CoachPanelProps {
  isMockMode?: boolean;
}

export default function CoachPanel({ isMockMode = false }: CoachPanelProps) {
  const { toast } = useToast();
  const { confirm } = useDialog();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [applications, setApplications] = useState<ApplicationOption[]>([]);
  const [targetAppId, setTargetAppId] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [renderedMessages, setRenderedMessages] = useState<Map<string, string>>(new Map());

  // Scroll to bottom when messages change
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => { scrollToBottom(); }, [messages, sending]);

  // Fetch chat history
  useEffect(() => {
    const loadHistory = async () => {
      try {
        const res = await fetch('/api/v1/coach/chat');
        const data = await res.json();
        if (res.ok) setMessages(data.history || []);
      } catch (err) {
        console.error('Failed to load chat history:', err);
      } finally {
        setLoading(false);
      }
    };
    loadHistory();
  }, []);

  // Fetch applications for context targeting
  useEffect(() => {
    const loadApps = async () => {
      try {
        const res = await fetch('/api/v1/applications');
        const data = await res.json();
        if (res.ok) setApplications(data.applications || []);
      } catch (err) {
        console.error('Failed to load applications:', err);
      }
    };
    loadApps();
  }, []);

  // Render assistant messages from Markdown to sanitized HTML.
  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const rendered = new Map<string, string>();
      for (const msg of messages) {
        if (msg.sender === 'assistant') {
          rendered.set(msg.id, await renderMarkdown(msg.message));
        }
      }
      if (!cancelled) setRenderedMessages(rendered);
    })();

    return () => {
      cancelled = true;
    };
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || sending) return;

    const userMessage = input.trim();
    setInput('');
    setSending(true);

    // Optimistically add user message to UI
    const tempUserMsg: ChatMessage = {
      id: `temp-${Date.now()}`,
      sender: 'user',
      message: userMessage,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempUserMsg]);

    try {
      const res = await fetch('/api/v1/coach/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMessage,
          isMockMode,
          targetApplicationId: targetAppId || undefined,
        }),
      });

      const data = await res.json();

      if (res.ok && data.message) {
        // Replace temp user message and add assistant response
        setMessages((prev) => {
          const filtered = prev.filter((m) => m.id !== tempUserMsg.id);
          // Re-fetch full history to keep in sync
          return [...filtered, { ...tempUserMsg, id: `user-${Date.now()}` }, data.message];
        });
      } else {
        toast({
          variant: 'error',
          title: 'The coach could not reply',
          description: data.error?.message,
        });
      }
    } catch (err) {
      console.error('Send message error:', err);
      toast({ variant: 'error', title: 'Network error', description: 'Please try again.' });
    } finally {
      setSending(false);
    }
  };

  const handleClearChat = async () => {
    const ok = await confirm({
      title: 'Clear conversation history?',
      body: 'Every message in this conversation will be permanently deleted. This cannot be undone.',
      confirmLabel: 'Clear history',
      destructive: true,
    });
    if (!ok) return;

    try {
      const res = await fetch('/api/v1/coach/chat', { method: 'DELETE' });
      if (res.ok) {
        setMessages([]);
        toast({ variant: 'success', title: 'Conversation cleared' });
      } else {
        toast({ variant: 'error', title: 'Could not clear the conversation' });
      }
    } catch (err) {
      console.error('Clear chat error:', err);
      toast({ variant: 'error', title: 'Network error', description: 'Please try again.' });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div>
          <div className={styles.headerTitle}>
            <Sparkles size={14} style={{ marginRight: '6px', verticalAlign: 'middle' }} />
            {isMockMode ? 'Mock Interview Practice' : 'AI Career Coach'}
          </div>
          <div className={styles.headerSubtitle}>
            {isMockMode
              ? 'Practice behavioral and technical interview questions with AI feedback.'
              : 'Ask about job strategy, negotiation, networking, or career planning.'}
          </div>
        </div>

        <div className={styles.selectArea}>
          {applications.length > 0 && (
            <select
              className={styles.select}
              value={targetAppId}
              onChange={(e) => setTargetAppId(e.target.value)}
            >
              <option value="">General context</option>
              {applications.map((app) => (
                <option key={app.id} value={app.id}>
                  {app.jobTitle} — {app.company.name}
                </option>
              ))}
            </select>
          )}
          <Button variant="ghost" size="sm" onClick={handleClearChat} title="Clear chat">
            <Trash2 size={14} />
          </Button>
        </div>
      </div>

      <div className={styles.messages}>
        {loading ? (
          <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 'var(--spacing-lg)' }}>
            Loading conversation...
          </div>
        ) : messages.length === 0 ? (
          <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 'var(--spacing-xl)', fontSize: 'var(--font-size-sm)' }}>
            {isMockMode
              ? 'Start your mock interview by typing "Begin my mock interview" or ask a practice question.'
              : 'Ask me anything about your job search, career strategy, or professional development.'}
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`${styles.messageRow} ${msg.sender === 'user' ? styles.userRow : styles.assistantRow}`}
            >
              <div className={`${styles.bubble} ${msg.sender === 'user' ? styles.userBubble : styles.assistantBubble}`}>
                {msg.sender === 'assistant' && renderedMessages.has(msg.id) ? (
                  // Safe: renderMarkdown sanitizes with DOMPurify. Until it resolves the
                  // message renders as plain text rather than as unsanitized HTML.
                  <div dangerouslySetInnerHTML={{ __html: renderedMessages.get(msg.id)! }} />
                ) : (
                  msg.message
                )}
              </div>
            </div>
          ))
        )}

        {sending && (
          <div className={`${styles.messageRow} ${styles.assistantRow}`}>
            <div className={styles.typingIndicator}>
              <span className={styles.dot} />
              <span className={styles.dot} />
              <span className={styles.dot} />
              Thinking...
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      <div className={styles.inputBar}>
        <input
          className={styles.input}
          type="text"
          placeholder={isMockMode ? 'Type your answer or ask for the next question...' : 'Ask your career question...'}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={sending}
        />
        <Button variant="primary" size="sm" onClick={handleSend} loading={sending} disabled={!input.trim()}>
          <Send size={16} />
        </Button>
      </div>
    </div>
  );
}
