'use client';

import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import ErrorBanner from '../ui/ErrorBanner';
import { useApiResource } from '@/hooks/useApiResource';
import styles from './CalendarView.module.css';

interface CalendarEvent {
  type: 'interview' | 'deadline';
  id: string;
  title: string;
  date: string;
  status: string;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MAX_VISIBLE_EVENTS = 2;
const EMPTY_EVENTS: CalendarEvent[] = [];

export default function CalendarView() {
  const today = new Date();
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [year, setYear] = useState(today.getFullYear());

  // The URL carries the month, so paging the calendar refetches automatically and the
  // hook cancels the request for the month the user just navigated away from.
  const {
    data: events,
    loading,
    error,
    refresh: fetchEvents,
  } = useApiResource<CalendarEvent[]>(
    `/api/v1/calendar?month=${month}&year=${year}`,
    (payload) => (payload as { events?: CalendarEvent[] }).events ?? [],
    EMPTY_EVENTS
  );

  const goToPrev = () => {
    if (month === 1) { setMonth(12); setYear(year - 1); }
    else setMonth(month - 1);
  };

  const goToNext = () => {
    if (month === 12) { setMonth(1); setYear(year + 1); }
    else setMonth(month + 1);
  };

  const goToToday = () => {
    setMonth(today.getMonth() + 1);
    setYear(today.getFullYear());
  };

  // Build calendar grid cells
  const firstDay = new Date(year, month - 1, 1);
  const lastDay = new Date(year, month, 0);
  const startDow = firstDay.getDay();
  const daysInMonth = lastDay.getDate();

  // Prev month trailing days
  const prevMonthLastDay = new Date(year, month - 1, 0).getDate();
  const cells: { day: number; isCurrentMonth: boolean; date: Date }[] = [];

  for (let i = startDow - 1; i >= 0; i--) {
    const d = prevMonthLastDay - i;
    cells.push({ day: d, isCurrentMonth: false, date: new Date(year, month - 2, d) });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ day: d, isCurrentMonth: true, date: new Date(year, month - 1, d) });
  }

  // Fill remaining cells to complete the grid (6 rows × 7 cols = 42)
  const remaining = 42 - cells.length;
  for (let d = 1; d <= remaining; d++) {
    cells.push({ day: d, isCurrentMonth: false, date: new Date(year, month, d) });
  }

  // Map events to day keys
  const eventsByDay = new Map<string, CalendarEvent[]>();
  for (const evt of events) {
    const d = new Date(evt.date);
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    if (!eventsByDay.has(key)) eventsByDay.set(key, []);
    eventsByDay.get(key)!.push(evt);
  }

  const isToday = (date: Date) =>
    date.getDate() === today.getDate() &&
    date.getMonth() === today.getMonth() &&
    date.getFullYear() === today.getFullYear();

  const monthLabel = new Date(year, month - 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className={styles.container}>
      <ErrorBanner message={error} onRetry={fetchEvents} />

      <div className={styles.header}>
        <div className={styles.navGroup}>
          <button onClick={goToPrev} className={styles.navBtn} aria-label="Previous month">
            <ChevronLeft size={16} />
          </button>
          <span className={styles.monthLabel}>{monthLabel}</span>
          <button onClick={goToNext} className={styles.navBtn} aria-label="Next month">
            <ChevronRight size={16} />
          </button>
        </div>
        <button onClick={goToToday} className={styles.todayBtn}>Today</button>
      </div>

      <div className={styles.grid} role="grid" aria-label="Calendar">
        {WEEKDAYS.map((d) => (
          <div key={d} className={styles.dayHeader}>{d}</div>
        ))}

        {cells.map((cell, idx) => {
          const key = `${cell.date.getFullYear()}-${cell.date.getMonth()}-${cell.date.getDate()}`;
          const dayEvents = eventsByDay.get(key) || [];
          const isCurrentDay = isToday(cell.date);

          return (
            <div
              key={idx}
              className={`${styles.cell} ${!cell.isCurrentMonth ? styles.otherMonth : ''} ${isCurrentDay ? styles.today : ''}`}
              role="gridcell"
            >
              <span className={`${styles.dayNumber} ${isCurrentDay ? styles.todayNumber : ''}`}>
                {cell.day}
              </span>

              {!loading && dayEvents.slice(0, MAX_VISIBLE_EVENTS).map((evt) => (
                <div
                  key={evt.id}
                  className={`${styles.event} ${evt.type === 'interview' ? styles.interviewEvent : styles.deadlineEvent}`}
                  title={evt.title}
                >
                  {evt.title}
                </div>
              ))}

              {dayEvents.length > MAX_VISIBLE_EVENTS && (
                <span className={styles.moreEvents}>
                  +{dayEvents.length - MAX_VISIBLE_EVENTS} more
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
