'use client';

import React from 'react';
import { Briefcase, Users, Building2, CalendarCheck } from 'lucide-react';
import ErrorBanner from '../ui/ErrorBanner';
import { useApiResource } from '@/hooks/useApiResource';
import styles from './AnalyticsDashboard.module.css';

interface AnalyticsSummary {
  totalApplications: number;
  totalInterviews: number;
  totalCompanies: number;
  totalContacts: number;
  pipelineBreakdown: { stage: string; count: number }[];
  interviewStatusBreakdown: { status: string; count: number }[];
  weeklyApplications: { week: string; count: number }[];
  conversionRates: {
    applicationRate: number;
    interviewRate: number;
    offerRate: number;
    rejectionRate: number;
  };
}

const PIPELINE_COLORS: Record<string, string> = {
  wishlist: '#6366f1',
  applied: '#38bdf8',
  interviewing: '#fbbf24',
  offer: '#4ade80',
  rejected: '#f87171',
};

export default function AnalyticsDashboard() {
  const { data, loading, error, refresh } = useApiResource<AnalyticsSummary | null>(
    '/api/v1/analytics',
    (payload) => (payload as { analytics?: AnalyticsSummary }).analytics ?? null,
    null
  );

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
        <ErrorBanner message={error ?? 'Unable to load analytics data.'} onRetry={refresh} />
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

  const conversions = [
    {
      label: 'Submitted',
      value: data.conversionRates.applicationRate,
      hint: 'of tracked roles you actually applied to',
      color: '#38bdf8',
    },
    {
      label: 'Interview rate',
      value: data.conversionRates.interviewRate,
      hint: 'of submitted applications reached an interview',
      color: '#fbbf24',
    },
    {
      label: 'Offer rate',
      value: data.conversionRates.offerRate,
      hint: 'of submitted applications became an offer',
      color: '#4ade80',
    },
    {
      label: 'Rejection rate',
      value: data.conversionRates.rejectionRate,
      hint: 'of submitted applications were rejected',
      color: '#f87171',
    },
  ];

  return (
    <div className={styles.container}>
      <ErrorBanner message={error} onRetry={refresh} />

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

      {/* Conversion rates — measured against submitted applications, not the wishlist */}
      <div className={styles.chartCard}>
        <span className={styles.chartTitle}>Funnel conversion</span>
        <div className={styles.conversionGrid}>
          {conversions.map((rate) => (
            <div key={rate.label} className={styles.conversionItem}>
              <span className={styles.conversionValue} style={{ color: rate.color }}>
                {rate.value}%
              </span>
              <span className={styles.conversionLabel}>{rate.label}</span>
              <span className={styles.conversionHint}>{rate.hint}</span>
              <div className={styles.conversionTrack}>
                <div
                  className={styles.conversionFill}
                  style={{ width: `${Math.min(100, rate.value)}%`, background: rate.color }}
                />
              </div>
            </div>
          ))}
        </div>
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
