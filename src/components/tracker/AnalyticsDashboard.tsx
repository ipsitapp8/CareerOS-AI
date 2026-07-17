'use client';

import React, { useState, useEffect } from 'react';
import { Briefcase, Users, Building2, CalendarCheck } from 'lucide-react';
import styles from './AnalyticsDashboard.module.css';

interface AnalyticsSummary {
  totalApplications: number;
  totalInterviews: number;
  totalCompanies: number;
  totalContacts: number;
  pipelineBreakdown: { stage: string; count: number }[];
  interviewStatusBreakdown: { status: string; count: number }[];
  weeklyApplications: { week: string; count: number }[];
}

const PIPELINE_COLORS: Record<string, string> = {
  wishlist: '#6366f1',
  applied: '#38bdf8',
  interviewing: '#fbbf24',
  offer: '#4ade80',
  rejected: '#f87171',
};

export default function AnalyticsDashboard() {
  const [data, setData] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAnalytics = async () => {
      try {
        const res = await fetch('/api/v1/analytics');
        const json = await res.json();
        if (res.ok) setData(json.analytics);
      } catch (err) {
        console.error('Failed to fetch analytics:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchAnalytics();
  }, []);

  if (loading) {
    return (
      <div className={styles.container}>
        <div style={{ display: 'flex', justifyContent: 'center', padding: 'var(--spacing-xl)' }}>
          <div style={{ width: 28, height: 28, border: '2px solid var(--border-primary)', borderTopColor: 'var(--text-accent)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className={styles.container}>
        <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 'var(--spacing-xl)' }}>
          Unable to load analytics data.
        </div>
      </div>
    );
  }

  const maxPipelineCount = Math.max(...data.pipelineBreakdown.map((p) => p.count), 1);
  const maxWeeklyCount = Math.max(...data.weeklyApplications.map((w) => w.count), 1);

  const stats = [
    { label: 'Applications', value: data.totalApplications, icon: Briefcase, color: '#6366f1' },
    { label: 'Interviews', value: data.totalInterviews, icon: CalendarCheck, color: '#38bdf8' },
    { label: 'Companies', value: data.totalCompanies, icon: Building2, color: '#fbbf24' },
    { label: 'Contacts', value: data.totalContacts, icon: Users, color: '#4ade80' },
  ];

  return (
    <div className={styles.container}>
      {/* Stat Cards */}
      <div className={styles.statsGrid}>
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className={styles.statCard}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Icon size={16} style={{ color: s.color }} />
                <span className={styles.statLabel}>{s.label}</span>
              </div>
              <span className={styles.statValue}>{s.value}</span>
            </div>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className={styles.chartsRow}>
        {/* Pipeline Funnel */}
        <div className={styles.chartCard}>
          <span className={styles.chartTitle}>Application Pipeline</span>
          <div className={styles.funnel}>
            {['wishlist', 'applied', 'interviewing', 'offer', 'rejected'].map((stage) => {
              const item = data.pipelineBreakdown.find((p) => p.stage === stage);
              const cnt = item?.count || 0;
              const pct = maxPipelineCount > 0 ? (cnt / maxPipelineCount) * 100 : 0;
              return (
                <div key={stage} className={styles.funnelRow}>
                  <span className={styles.funnelLabel}>{stage}</span>
                  <div className={styles.funnelBarTrack}>
                    <div
                      className={styles.funnelBarFill}
                      style={{
                        width: `${Math.max(pct, 2)}%`,
                        backgroundColor: PIPELINE_COLORS[stage] || 'var(--text-accent)',
                      }}
                    />
                  </div>
                  <span className={styles.funnelCount}>{cnt}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Weekly Bar Chart */}
        <div className={styles.chartCard}>
          <span className={styles.chartTitle}>Weekly Application Trend</span>
          {data.weeklyApplications.length === 0 ? (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--font-size-xs)', padding: 'var(--spacing-lg)' }}>
              No data yet. Start adding applications to see trends.
            </div>
          ) : (
            <div className={styles.barChart}>
              {data.weeklyApplications.map((w) => {
                const heightPct = (w.count / maxWeeklyCount) * 100;
                const weekLabel = new Date(w.week).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
                return (
                  <div key={w.week} className={styles.barCol}>
                    <span className={styles.barValue}>{w.count}</span>
                    <div className={styles.bar} style={{ height: `${Math.max(heightPct, 5)}%` }} />
                    <span className={styles.barLabel}>{weekLabel}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Interview Status Breakdown */}
      <div className={styles.chartCard}>
        <span className={styles.chartTitle}>Interview Status Breakdown</span>
        <div className={styles.funnel}>
          {['scheduled', 'completed', 'cancelled'].map((status) => {
            const item = data.interviewStatusBreakdown.find((i) => i.status === status);
            const cnt = item?.count || 0;
            const maxIntCount = Math.max(...data.interviewStatusBreakdown.map((i) => i.count), 1);
            const pct = maxIntCount > 0 ? (cnt / maxIntCount) * 100 : 0;
            const colors: Record<string, string> = {
              scheduled: '#38bdf8',
              completed: '#4ade80',
              cancelled: '#f87171',
            };
            return (
              <div key={status} className={styles.funnelRow}>
                <span className={styles.funnelLabel}>{status}</span>
                <div className={styles.funnelBarTrack}>
                  <div
                    className={styles.funnelBarFill}
                    style={{
                      width: `${Math.max(pct, 2)}%`,
                      backgroundColor: colors[status] || 'var(--text-accent)',
                    }}
                  />
                </div>
                <span className={styles.funnelCount}>{cnt}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
