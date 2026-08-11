import React from 'react';
import {
  DEFAULT_ACCENT_COLOR,
  DEFAULT_TEMPLATE,
  type ResumeData,
  type ResumeTemplate,
} from '@/services/resume/data';
import styles from './ResumeDocument.module.css';

/**
 * Renders a structured resume as a printable document.
 *
 * Deliberately a plain, hook-free component with no `'use client'` directive, so the same
 * code renders three ways: server-side on the public page, inside the client-side builder
 * preview, and into the print stylesheet when the user exports a PDF. One implementation
 * means the preview cannot drift from what gets published or printed.
 *
 * Every value is rendered as a React text node, so resume content — which includes model
 * output — is escaped by construction and no HTML sanitization is involved.
 */

interface ResumeDocumentProps {
  data: ResumeData;
  template?: ResumeTemplate;
  accentColor?: string;
  /** Renders the page shadow and fixed width. Off inside the builder's fluid preview pane. */
  paged?: boolean;
}

/** Renders `start - end`, tolerating either side being blank. */
function Period({ start, end }: { start: string; end: string }) {
  const text = [start.trim(), end.trim()].filter(Boolean).join(' — ');
  return text ? <span className={styles.period}>{text}</span> : null;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>{title}</h2>
      {children}
    </section>
  );
}

/** Turns a bare domain into a usable href without rewriting one that already has a scheme. */
function toHref(value: string): string {
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}

function ContactLink({ value }: { value: string }) {
  const isEmail = value.includes('@') && !value.includes('/');
  return (
    <a
      className={styles.contactItem}
      href={isEmail ? `mailto:${value}` : toHref(value)}
      rel="noopener noreferrer nofollow"
    >
      {value}
    </a>
  );
}

export default function ResumeDocument({
  data,
  template = DEFAULT_TEMPLATE,
  accentColor = DEFAULT_ACCENT_COLOR,
  paged = true,
}: ResumeDocumentProps) {
  const { basics } = data;

  const hasExperience = data.experience.length > 0;
  const hasProjects = data.projects.length > 0;
  const hasEducation = data.education.length > 0;
  const hasSkills = data.skills.some((group) => group.items.length > 0);
  const hasCertifications = data.certifications.length > 0;

  const links = [basics.website, basics.linkedin, basics.github].filter(
    (value): value is string => Boolean(value)
  );

  return (
    <article
      className={[styles.document, styles[template], paged ? styles.paged : '']
        .filter(Boolean)
        .join(' ')}
      // The accent is a validated hex triple (see `accentColorSchema`), so it cannot carry
      // extra declarations into the style attribute.
      style={{ '--resume-accent': accentColor } as React.CSSProperties}
    >
      <header className={styles.header}>
        <h1 className={styles.name}>{basics.fullName || 'Your Name'}</h1>
        {basics.headline && <p className={styles.headline}>{basics.headline}</p>}

        <div className={styles.contact}>
          {basics.email && <ContactLink value={basics.email} />}
          {basics.phone && <span className={styles.contactItem}>{basics.phone}</span>}
          {basics.location && <span className={styles.contactItem}>{basics.location}</span>}
          {links.map((value) => (
            <ContactLink key={value} value={value} />
          ))}
        </div>
      </header>

      {basics.summary && (
        <Section title="Summary">
          <p className={styles.summary}>{basics.summary}</p>
        </Section>
      )}

      {hasExperience && (
        <Section title="Experience">
          {data.experience.map((entry) => (
            <div key={entry.id} className={styles.entry}>
              <div className={styles.entryHead}>
                <h3 className={styles.entryTitle}>
                  {entry.role}
                  {entry.company && <span className={styles.entryOrg}> · {entry.company}</span>}
                </h3>
                <Period start={entry.startDate} end={entry.endDate} />
              </div>
              {entry.location && <p className={styles.entryMeta}>{entry.location}</p>}
              {entry.bullets.length > 0 && (
                <ul className={styles.bullets}>
                  {entry.bullets.map((bullet, index) => (
                    <li key={index}>{bullet}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </Section>
      )}

      {hasProjects && (
        <Section title="Projects">
          {data.projects.map((entry) => (
            <div key={entry.id} className={styles.entry}>
              <div className={styles.entryHead}>
                <h3 className={styles.entryTitle}>{entry.name}</h3>
                {entry.link && (
                  <a
                    className={styles.period}
                    href={toHref(entry.link)}
                    rel="noopener noreferrer nofollow"
                  >
                    {entry.link}
                  </a>
                )}
              </div>
              {entry.description && <p className={styles.entryMeta}>{entry.description}</p>}
              {entry.bullets.length > 0 && (
                <ul className={styles.bullets}>
                  {entry.bullets.map((bullet, index) => (
                    <li key={index}>{bullet}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </Section>
      )}

      {hasSkills && (
        <Section title="Skills">
          <dl className={styles.skills}>
            {data.skills
              .filter((group) => group.items.length > 0)
              .map((group) => (
                <div key={group.id} className={styles.skillRow}>
                  <dt className={styles.skillCategory}>{group.category}</dt>
                  <dd className={styles.skillItems}>{group.items.join(' · ')}</dd>
                </div>
              ))}
          </dl>
        </Section>
      )}

      {hasEducation && (
        <Section title="Education">
          {data.education.map((entry) => (
            <div key={entry.id} className={styles.entry}>
              <div className={styles.entryHead}>
                <h3 className={styles.entryTitle}>
                  {[entry.degree, entry.field].filter(Boolean).join(', ')}
                  {entry.school && <span className={styles.entryOrg}> · {entry.school}</span>}
                </h3>
                <Period start={entry.startDate} end={entry.endDate} />
              </div>
              {entry.details && <p className={styles.entryMeta}>{entry.details}</p>}
            </div>
          ))}
        </Section>
      )}

      {hasCertifications && (
        <Section title="Certifications">
          <ul className={styles.bullets}>
            {data.certifications.map((entry) => (
              <li key={entry.id}>
                {[entry.name, entry.issuer, entry.date].filter(Boolean).join(' — ')}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </article>
  );
}
