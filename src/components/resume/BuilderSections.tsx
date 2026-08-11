'use client';

import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  Sparkles,
  Loader2,
  User,
  Briefcase,
  FolderGit2,
  GraduationCap,
  Wrench,
  Award,
} from 'lucide-react';
import type {
  ResumeData,
  ResumeBasics,
  ExperienceEntry,
  EducationEntry,
  ProjectEntry,
  SkillGroup,
  CertificationEntry,
} from '@/services/resume/data';
import styles from './builder.module.css';

/**
 * The form half of the resume builder.
 *
 * Every section is a controlled editor over one slice of {@link ResumeData}; none of them
 * fetch or save anything. The parent owns the whole document and the autosave, which keeps
 * the "what does the preview show" question to a single source of truth.
 *
 * The one exception is {@link BulletEditor}, which calls the rewrite endpoint — that request
 * is scoped to a single line, returns suggestions rather than applying them, and writes
 * nothing until the user picks one.
 */

// ----- Shared primitives -----

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
}) {
  return (
    <label className={styles.field}>
      <span className={styles.fieldLabel}>{label}</span>
      <input
        type={type}
        className={styles.input}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function TextArea({
  label,
  value,
  onChange,
  placeholder,
  rows = 3,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
}) {
  return (
    <label className={styles.field}>
      <span className={styles.fieldLabel}>{label}</span>
      <textarea
        className={styles.textarea}
        rows={rows}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

/**
 * A repeating section — experience, projects, education, skills, certifications.
 *
 * These five differ only in the fields inside each row, so add / remove / reorder / empty
 * state live here once and each section supplies `renderEntry`. Written per-section it was
 * the same forty lines five times, with five chances to get the reorder edge cases wrong.
 */
function ListSection<T extends { id: string }>({
  title,
  icon,
  entries,
  onChange,
  createEntry,
  renderEntry,
  addLabel,
  emptyHint,
}: {
  title: string;
  icon: React.ReactNode;
  entries: T[];
  onChange: (entries: T[]) => void;
  createEntry: () => T;
  renderEntry: (entry: T, update: (patch: Partial<T>) => void) => React.ReactNode;
  addLabel: string;
  emptyHint: string;
}) {
  const update = (id: string, patch: Partial<T>) => {
    onChange(entries.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)));
  };

  const remove = (id: string) => onChange(entries.filter((entry) => entry.id !== id));

  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= entries.length) return;
    const next = [...entries];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  return (
    <section className={styles.section}>
      <header className={styles.sectionHead}>
        <h3 className={styles.sectionTitle}>
          <span className={styles.sectionIcon} aria-hidden="true">
            {icon}
          </span>
          {title}
        </h3>
        <button
          type="button"
          className={styles.addButton}
          onClick={() => onChange([...entries, createEntry()])}
        >
          <Plus size={13} aria-hidden="true" />
          {addLabel}
        </button>
      </header>

      {entries.length === 0 ? (
        <p className={styles.emptyHint}>{emptyHint}</p>
      ) : (
        entries.map((entry, index) => (
          <div key={entry.id} className={styles.entryCard}>
            <div className={styles.entryTools}>
              <button
                type="button"
                className={styles.iconButton}
                onClick={() => move(index, -1)}
                disabled={index === 0}
                aria-label={`Move ${title} entry ${index + 1} up`}
              >
                <ChevronUp size={14} />
              </button>
              <button
                type="button"
                className={styles.iconButton}
                onClick={() => move(index, 1)}
                disabled={index === entries.length - 1}
                aria-label={`Move ${title} entry ${index + 1} down`}
              >
                <ChevronDown size={14} />
              </button>
              <button
                type="button"
                className={`${styles.iconButton} ${styles.iconDanger}`}
                onClick={() => remove(entry.id)}
                aria-label={`Remove ${title} entry ${index + 1}`}
              >
                <Trash2 size={14} />
              </button>
            </div>

            {renderEntry(entry, (patch) => update(entry.id, patch))}
          </div>
        ))
      )}
    </section>
  );
}

/**
 * Bullet list with a per-line "strengthen" action.
 *
 * Suggestions are shown, not applied. Silently overwriting what someone wrote about their
 * own career with model output would be the wrong default, so the rewrite lands in a picker
 * and the original stays until they choose a replacement.
 */
function BulletEditor({
  bullets,
  role,
  onChange,
}: {
  bullets: string[];
  role: string;
  onChange: (bullets: string[]) => void;
}) {
  const [rewritingIndex, setRewritingIndex] = useState<number | null>(null);
  const [suggestions, setSuggestions] = useState<{ index: number; variants: string[] } | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  const setBullet = (index: number, value: string) => {
    onChange(bullets.map((bullet, i) => (i === index ? value : bullet)));
  };

  const rewrite = async (index: number) => {
    const bullet = bullets[index]?.trim();
    if (!bullet) return;

    setRewritingIndex(index);
    setError(null);
    setSuggestions(null);

    try {
      const res = await fetch('/api/v1/resumes/rewrite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bullet, role }),
      });
      const payload = await res.json();

      if (!res.ok) {
        setError(payload.error?.message ?? 'Could not rewrite that line.');
        return;
      }

      setSuggestions({ index, variants: payload.variants ?? [] });
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setRewritingIndex(null);
    }
  };

  return (
    <div className={styles.bulletEditor}>
      <span className={styles.fieldLabel}>Bullets</span>

      {bullets.map((bullet, index) => (
        <div key={index} className={styles.bulletRow}>
          <textarea
            className={styles.bulletInput}
            rows={2}
            value={bullet}
            placeholder="Built X, reducing Y by Z% — start with a verb, end with a number."
            onChange={(event) => setBullet(index, event.target.value)}
          />

          <div className={styles.bulletTools}>
            <button
              type="button"
              className={styles.iconButton}
              onClick={() => rewrite(index)}
              disabled={rewritingIndex !== null || !bullet.trim()}
              title="Rewrite this bullet with AI"
              aria-label={`Strengthen bullet ${index + 1}`}
            >
              {rewritingIndex === index ? (
                <Loader2 size={14} className={styles.spin} />
              ) : (
                <Sparkles size={14} />
              )}
            </button>
            <button
              type="button"
              className={`${styles.iconButton} ${styles.iconDanger}`}
              onClick={() => onChange(bullets.filter((_, i) => i !== index))}
              aria-label={`Remove bullet ${index + 1}`}
            >
              <Trash2 size={14} />
            </button>
          </div>

          {suggestions?.index === index && (
            <div className={styles.suggestions}>
              <span className={styles.suggestionsLabel}>Pick a stronger version</span>
              {suggestions.variants.map((variant, i) => (
                <button
                  key={i}
                  type="button"
                  className={styles.suggestion}
                  onClick={() => {
                    setBullet(index, variant);
                    setSuggestions(null);
                  }}
                >
                  {variant}
                </button>
              ))}
              <button
                type="button"
                className={styles.suggestionDismiss}
                onClick={() => setSuggestions(null)}
              >
                Keep mine
              </button>
            </div>
          )}
        </div>
      ))}

      {error && <p className={styles.inlineError}>{error}</p>}

      <button
        type="button"
        className={styles.addButton}
        onClick={() => onChange([...bullets, ''])}
      >
        <Plus size={13} aria-hidden="true" />
        Add bullet
      </button>
    </div>
  );
}

// ----- Sections -----

export function BasicsSection({
  basics,
  onChange,
}: {
  basics: ResumeBasics;
  onChange: (patch: Partial<ResumeBasics>) => void;
}) {
  return (
    <section className={styles.section}>
      <header className={styles.sectionHead}>
        <h3 className={styles.sectionTitle}>
          <span className={styles.sectionIcon} aria-hidden="true">
            <User size={14} />
          </span>
          Details
        </h3>
      </header>

      <div className={styles.grid2}>
        <Field
          label="Full name"
          value={basics.fullName}
          onChange={(fullName) => onChange({ fullName })}
          placeholder="Ada Lovelace"
        />
        <Field
          label="Headline"
          value={basics.headline ?? ''}
          onChange={(headline) => onChange({ headline })}
          placeholder="Senior Backend Engineer"
        />
        <Field
          label="Email"
          type="email"
          value={basics.email ?? ''}
          onChange={(email) => onChange({ email })}
          placeholder="you@example.com"
        />
        <Field
          label="Phone"
          value={basics.phone ?? ''}
          onChange={(phone) => onChange({ phone })}
          placeholder="+1 555 0100"
        />
        <Field
          label="Location"
          value={basics.location ?? ''}
          onChange={(location) => onChange({ location })}
          placeholder="Berlin, DE"
        />
        <Field
          label="Website"
          value={basics.website ?? ''}
          onChange={(website) => onChange({ website })}
          placeholder="yoursite.com"
        />
        <Field
          label="LinkedIn"
          value={basics.linkedin ?? ''}
          onChange={(linkedin) => onChange({ linkedin })}
          placeholder="linkedin.com/in/you"
        />
        <Field
          label="GitHub"
          value={basics.github ?? ''}
          onChange={(github) => onChange({ github })}
          placeholder="github.com/you"
        />
      </div>

      <TextArea
        label="Summary"
        rows={4}
        value={basics.summary ?? ''}
        onChange={(summary) => onChange({ summary })}
        placeholder="Two or three sentences on the problems you solve and the impact you have had."
      />
    </section>
  );
}

export function ExperienceSection({
  entries,
  onChange,
}: {
  entries: ExperienceEntry[];
  onChange: (entries: ExperienceEntry[]) => void;
}) {
  return (
    // The type argument is explicit because `createEntry` returns a literal without the
    // optional fields, and inference would otherwise narrow T to that shape.
    <ListSection<ExperienceEntry>
      title="Experience"
      icon={<Briefcase size={14} />}
      addLabel="Add role"
      emptyHint="Add the roles you want this resume to lead with."
      entries={entries}
      onChange={onChange}
      createEntry={() => ({
        id: crypto.randomUUID(),
        company: '',
        role: '',
        startDate: '',
        endDate: '',
        bullets: [''],
      })}
      renderEntry={(entry, update) => (
        <>
          <div className={styles.grid2}>
            <Field
              label="Role"
              value={entry.role}
              onChange={(role) => update({ role })}
              placeholder="Senior Engineer"
            />
            <Field
              label="Company"
              value={entry.company}
              onChange={(company) => update({ company })}
              placeholder="Acme Inc"
            />
            <Field
              label="Start"
              value={entry.startDate}
              onChange={(startDate) => update({ startDate })}
              placeholder="Jan 2022"
            />
            <Field
              label="End"
              value={entry.endDate}
              onChange={(endDate) => update({ endDate })}
              placeholder="Present"
            />
          </div>
          <Field
            label="Location"
            value={entry.location ?? ''}
            onChange={(location) => update({ location })}
            placeholder="Remote"
          />
          <BulletEditor
            bullets={entry.bullets}
            role={entry.role}
            onChange={(bullets) => update({ bullets })}
          />
        </>
      )}
    />
  );
}

export function ProjectsSection({
  entries,
  onChange,
}: {
  entries: ProjectEntry[];
  onChange: (entries: ProjectEntry[]) => void;
}) {
  return (
    <ListSection<ProjectEntry>
      title="Projects"
      icon={<FolderGit2 size={14} />}
      addLabel="Add project"
      emptyHint="Optional, but the fastest way to show work when your job history is short."
      entries={entries}
      onChange={onChange}
      createEntry={() => ({ id: crypto.randomUUID(), name: '', bullets: [''] })}
      renderEntry={(entry, update) => (
        <>
          <div className={styles.grid2}>
            <Field
              label="Name"
              value={entry.name}
              onChange={(name) => update({ name })}
              placeholder="CareerOS AI"
            />
            <Field
              label="Link"
              value={entry.link ?? ''}
              onChange={(link) => update({ link })}
              placeholder="github.com/you/project"
            />
          </div>
          <TextArea
            label="Description"
            rows={2}
            value={entry.description ?? ''}
            onChange={(description) => update({ description })}
            placeholder="One line on what it does and what you built."
          />
          <BulletEditor
            bullets={entry.bullets}
            role={entry.name}
            onChange={(bullets) => update({ bullets })}
          />
        </>
      )}
    />
  );
}

export function EducationSection({
  entries,
  onChange,
}: {
  entries: EducationEntry[];
  onChange: (entries: EducationEntry[]) => void;
}) {
  return (
    <ListSection<EducationEntry>
      title="Education"
      icon={<GraduationCap size={14} />}
      addLabel="Add education"
      emptyHint="Add your degree, bootcamp or relevant coursework."
      entries={entries}
      onChange={onChange}
      createEntry={() => ({
        id: crypto.randomUUID(),
        school: '',
        degree: '',
        startDate: '',
        endDate: '',
      })}
      renderEntry={(entry, update) => (
        <>
          <div className={styles.grid2}>
            <Field
              label="Degree"
              value={entry.degree}
              onChange={(degree) => update({ degree })}
              placeholder="BSc"
            />
            <Field
              label="Field"
              value={entry.field ?? ''}
              onChange={(field) => update({ field })}
              placeholder="Computer Science"
            />
            <Field
              label="School"
              value={entry.school}
              onChange={(school) => update({ school })}
              placeholder="State University"
            />
            <Field
              label="Years"
              value={entry.startDate}
              onChange={(startDate) => update({ startDate })}
              placeholder="2018"
            />
          </div>
          <Field
            label="Graduated"
            value={entry.endDate}
            onChange={(endDate) => update({ endDate })}
            placeholder="2022"
          />
          <TextArea
            label="Details"
            rows={2}
            value={entry.details ?? ''}
            onChange={(details) => update({ details })}
            placeholder="GPA, honours, relevant coursework."
          />
        </>
      )}
    />
  );
}

export function SkillsSection({
  entries,
  onChange,
}: {
  entries: SkillGroup[];
  onChange: (entries: SkillGroup[]) => void;
}) {
  return (
    <ListSection<SkillGroup>
      title="Skills"
      icon={<Wrench size={14} />}
      addLabel="Add group"
      emptyHint="Group your skills — ATS filters match on exact terms, so spell them out."
      entries={entries}
      onChange={onChange}
      createEntry={() => ({ id: crypto.randomUUID(), category: '', items: [] })}
      renderEntry={(entry, update) => (
        <>
          <Field
            label="Category"
            value={entry.category}
            onChange={(category) => update({ category })}
            placeholder="Languages"
          />
          <Field
            label="Skills (comma separated)"
            value={entry.items.join(', ')}
            onChange={(value) =>
              update({
                items: value
                  .split(',')
                  .map((item) => item.trim())
                  .filter(Boolean),
              })
            }
            placeholder="TypeScript, Go, SQL"
          />
        </>
      )}
    />
  );
}

export function CertificationsSection({
  entries,
  onChange,
}: {
  entries: CertificationEntry[];
  onChange: (entries: CertificationEntry[]) => void;
}) {
  return (
    <ListSection<CertificationEntry>
      title="Certifications"
      icon={<Award size={14} />}
      addLabel="Add certification"
      emptyHint="Certifications, licences or awards worth listing."
      entries={entries}
      onChange={onChange}
      createEntry={() => ({ id: crypto.randomUUID(), name: '' })}
      renderEntry={(entry, update) => (
        <div className={styles.grid2}>
          <Field
            label="Name"
            value={entry.name}
            onChange={(name) => update({ name })}
            placeholder="AWS Solutions Architect"
          />
          <Field
            label="Issuer"
            value={entry.issuer ?? ''}
            onChange={(issuer) => update({ issuer })}
            placeholder="Amazon Web Services"
          />
          <Field
            label="Date"
            value={entry.date ?? ''}
            onChange={(date) => update({ date })}
            placeholder="2024"
          />
        </div>
      )}
    />
  );
}

/** Convenience wrapper rendering every section in resume order. */
export function BuilderForm({
  data,
  onChange,
}: {
  data: ResumeData;
  onChange: (patch: Partial<ResumeData>) => void;
}) {
  return (
    <>
      <BasicsSection
        basics={data.basics}
        onChange={(patch) => onChange({ basics: { ...data.basics, ...patch } })}
      />
      <ExperienceSection
        entries={data.experience}
        onChange={(experience) => onChange({ experience })}
      />
      <ProjectsSection entries={data.projects} onChange={(projects) => onChange({ projects })} />
      <SkillsSection entries={data.skills} onChange={(skills) => onChange({ skills })} />
      <EducationSection
        entries={data.education}
        onChange={(education) => onChange({ education })}
      />
      <CertificationsSection
        entries={data.certifications}
        onChange={(certifications) => onChange({ certifications })}
      />
    </>
  );
}
