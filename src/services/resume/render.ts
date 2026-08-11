import type { ResumeData } from './data';

/**
 * Projects a structured resume down to Markdown.
 *
 * This is the bridge that lets the builder coexist with everything that already reads
 * `resumes.content`: the ATS analyser, the Markdown editor, and the live preview all keep
 * working unchanged because a builder resume still produces the same kind of document they
 * were written against. The projection runs server-side on every write, so `content` can
 * never drift from `data`.
 *
 * The layout mirrors `DEFAULT_RESUME_TEMPLATE` in `services/tracker/resume.ts` — headings
 * the analyser's keyword scan and the preview stylesheet already expect.
 */

/** Joins the parts of a contact line, dropping the ones the user left blank. */
function contactLine(data: ResumeData): string {
  const { email, phone, location, website, linkedin, github } = data.basics;
  return [email, phone, location, website, linkedin, github].filter(Boolean).join(' | ');
}

/** Renders `Jan 2022 - Present`, tolerating either side being blank. */
function dateRange(start: string, end: string): string {
  const from = start.trim();
  const to = end.trim();
  if (from && to) return `${from} - ${to}`;
  return from || to;
}

function bulletList(bullets: string[]): string[] {
  return bullets.map((bullet) => bullet.trim()).filter(Boolean).map((bullet) => `- ${bullet}`);
}

/**
 * Emits a section only when it has content, so an unfilled section never leaves a bare
 * heading in the exported document.
 */
function section(heading: string, body: string[]): string[] {
  const filled = body.filter((line) => line.trim().length > 0);
  return filled.length > 0 ? [`## ${heading}`, '', ...body] : [];
}

export function resumeDataToMarkdown(data: ResumeData): string {
  const lines: string[] = [];

  const name = data.basics.fullName.trim();
  lines.push(`# ${name || 'Your Name'}`);

  if (data.basics.headline) lines.push(data.basics.headline);

  const contact = contactLine(data);
  if (contact) lines.push(contact);

  lines.push('');

  if (data.basics.summary) {
    lines.push(...section('Professional Summary', [data.basics.summary, '']));
  }

  const experience = data.experience.flatMap((entry) => {
    const title = [entry.role, entry.company].filter(Boolean).join(' | ');
    const period = dateRange(entry.startDate, entry.endDate);
    const meta = [period, entry.location].filter(Boolean).join(' · ');

    return [
      `### ${title}`,
      ...(meta ? [`*${meta}*`] : []),
      ...bulletList(entry.bullets),
      '',
    ];
  });
  lines.push(...section('Experience', experience));

  const projects = data.projects.flatMap((entry) => {
    const heading = entry.link ? `### ${entry.name} — ${entry.link}` : `### ${entry.name}`;
    return [
      heading,
      ...(entry.description ? [entry.description] : []),
      ...bulletList(entry.bullets),
      '',
    ];
  });
  lines.push(...section('Projects', projects));

  const education = data.education.flatMap((entry) => {
    const qualification = [entry.degree, entry.field].filter(Boolean).join(' in ');
    const title = [qualification, entry.school].filter(Boolean).join(' | ');
    const period = dateRange(entry.startDate, entry.endDate);

    return [
      `### ${title}`,
      ...(period ? [`*${period}*`] : []),
      ...(entry.details ? [entry.details] : []),
      '',
    ];
  });
  lines.push(...section('Education', education));

  const skills = data.skills
    .filter((group) => group.items.some((item) => item.trim()))
    .map((group) => `- **${group.category}:** ${group.items.filter(Boolean).join(', ')}`);
  lines.push(...section('Skills', skills.length > 0 ? [...skills, ''] : []));

  const certifications = data.certifications.map((entry) =>
    `- ${[entry.name, entry.issuer, entry.date].filter(Boolean).join(' — ')}`
  );
  lines.push(
    ...section('Certifications', certifications.length > 0 ? [...certifications, ''] : [])
  );

  // Collapse the runs of blank lines the section joins leave behind.
  return lines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .concat('\n');
}

/**
 * Flattens a resume to plain prose. Used when a resume is sent to the model as context —
 * Markdown syntax there is noise that costs tokens and adds nothing to the analysis.
 */
export function resumeDataToPlainText(data: ResumeData): string {
  return resumeDataToMarkdown(data)
    .replace(/^#+\s*/gm, '')
    .replace(/[*_`]/g, '')
    .replace(/^- /gm, '• ');
}
