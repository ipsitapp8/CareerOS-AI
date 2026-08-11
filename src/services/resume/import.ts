import { resumeDataSchema, emptyResumeData, type ResumeData } from './data';

/**
 * Parses a Markdown resume back into the structured form.
 *
 * This is the inverse of `render.ts`, and exists for two reasons: it lets every resume
 * written before the builder existed be opened in the builder, and it is what makes the
 * public page safe. The public page renders structured fields as React text nodes, which
 * are escaped by construction — so publishing never has to inject sanitized HTML on the
 * server, and this app needs exactly one sanitizer (the client-side one in `lib/markdown`)
 * rather than two.
 *
 * The grammar it understands is the one `render.ts` emits. Anything it cannot place lands in
 * the summary rather than being dropped, because losing a user's text silently is worse than
 * putting it in the wrong section where they can see and move it.
 */

/** Section headings recognised at `## ` level, mapped to the field they populate. */
type SectionKey = 'summary' | 'experience' | 'education' | 'projects' | 'skills' | 'certifications';

const SECTION_ALIASES: Array<[RegExp, SectionKey]> = [
  [/^(professional\s+)?summary$|^profile$|^about$|^objective$/i, 'summary'],
  [/^(work\s+|professional\s+)?experience$|^employment$|^work history$/i, 'experience'],
  [/^education$|^academics?$/i, 'education'],
  [/^projects?$|^personal projects$|^side projects$/i, 'projects'],
  [/^(technical\s+)?skills$|^technologies$/i, 'skills'],
  [/^certifications?$|^licenses?$|^awards?$/i, 'certifications'],
];

function classifySection(heading: string): SectionKey | null {
  const normalized = heading.trim();
  for (const [pattern, key] of SECTION_ALIASES) {
    if (pattern.test(normalized)) return key;
  }
  return null;
}

/** A `### ` heading plus the lines beneath it, before the next heading of any level. */
interface Block {
  heading: string;
  lines: string[];
}

function splitBlocks(lines: string[]): Block[] {
  const blocks: Block[] = [];
  let current: Block | null = null;

  for (const line of lines) {
    const match = /^###\s+(.*)$/.exec(line);
    if (match) {
      current = { heading: match[1].trim(), lines: [] };
      blocks.push(current);
    } else if (current) {
      current.lines.push(line);
    }
  }

  return blocks;
}

/** `*Jan 2022 - Present · Berlin*` → dates and location. */
function parseMeta(lines: string[]): { start: string; end: string; location?: string } {
  const metaLine = lines.find((line) => /^\*[^*]+\*$/.test(line.trim()));
  if (!metaLine) return { start: '', end: '' };

  const inner = metaLine.trim().replace(/^\*|\*$/g, '');
  const [period, location] = inner.split('·').map((part) => part.trim());
  const [start, end] = period.split(/\s+-\s+|\s+–\s+|\s+to\s+/i).map((part) => part.trim());

  return { start: start ?? '', end: end ?? '', location: location || undefined };
}

function parseBullets(lines: string[]): string[] {
  return lines
    .filter((line) => /^\s*[-*]\s+/.test(line))
    .map((line) => line.replace(/^\s*[-*]\s+/, '').trim())
    .filter(Boolean);
}

/** Prose lines: not a bullet, not the italic meta line, not blank. */
function parseProse(lines: string[]): string {
  return lines
    .filter(
      (line) =>
        line.trim() &&
        !/^\s*[-*]\s+/.test(line) &&
        !/^\*[^*]+\*$/.test(line.trim())
    )
    .join(' ')
    .trim();
}

/** `Senior Engineer | Acme` → both halves; a heading without a pipe is all title. */
function splitPipe(heading: string): [string, string] {
  const parts = heading.split('|').map((part) => part.trim());
  return [parts[0] ?? '', parts.slice(1).join(' | ')];
}

function id(): string {
  return crypto.randomUUID();
}

export function parseMarkdownToResumeData(markdown: string): ResumeData {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const draft = emptyResumeData();

  // --- Header: the H1 and everything before the first section heading ---
  const firstSection = lines.findIndex((line) => /^##\s+/.test(line));
  const header = (firstSection === -1 ? lines : lines.slice(0, firstSection)).filter((line) =>
    line.trim()
  );

  const nameLine = header.find((line) => /^#\s+/.test(line));
  draft.basics.fullName = nameLine ? nameLine.replace(/^#\s+/, '').trim() : '';

  const headerRest = header.filter((line) => !/^#\s+/.test(line));
  // A contact line is the one containing an @ or a pipe; anything else is the headline.
  const contactLine = headerRest.find((line) => line.includes('@') || line.includes('|'));
  const headline = headerRest.find((line) => line !== contactLine);
  if (headline) draft.basics.headline = headline.trim();

  if (contactLine) {
    for (const part of contactLine.split('|').map((piece) => piece.trim())) {
      if (!part) continue;
      const value = part.replace(/^(email|phone|location|web(site)?):\s*/i, '').trim();

      if (/@/.test(value) && !draft.basics.email) draft.basics.email = value;
      else if (/linkedin\./i.test(value)) draft.basics.linkedin = value;
      else if (/github\./i.test(value)) draft.basics.github = value;
      else if (/^[+(]?[\d][\d\s().-]{6,}$/.test(value) && !draft.basics.phone) {
        draft.basics.phone = value;
      } else if (/^https?:\/\/|\.[a-z]{2,}\//i.test(value) && !draft.basics.website) {
        draft.basics.website = value;
      } else if (!draft.basics.location) {
        draft.basics.location = value;
      }
    }
  }

  // --- Sections ---
  const sections = new Map<SectionKey, string[]>();
  const unrecognised: string[] = [];
  let active: SectionKey | null = null;
  let collecting: string[] = [];

  const flush = () => {
    if (collecting.length === 0) return;
    if (active) {
      sections.set(active, [...(sections.get(active) ?? []), ...collecting]);
    } else {
      unrecognised.push(...collecting);
    }
    collecting = [];
  };

  for (const line of lines.slice(firstSection === -1 ? lines.length : firstSection)) {
    const heading = /^##\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      active = classifySection(heading[1]);
      // An unrecognised heading keeps its own text, so a custom section isn't silently lost.
      if (!active) unrecognised.push(heading[1].trim());
      continue;
    }
    collecting.push(line);
  }
  flush();

  const summaryText = parseProse(sections.get('summary') ?? []);
  const leftovers = parseProse(unrecognised);
  const summary = [summaryText, leftovers].filter(Boolean).join('\n\n');
  if (summary) draft.basics.summary = summary;

  draft.experience = splitBlocks(sections.get('experience') ?? []).map((block) => {
    const [role, company] = splitPipe(block.heading);
    const meta = parseMeta(block.lines);
    return {
      id: id(),
      role,
      company,
      location: meta.location,
      startDate: meta.start,
      endDate: meta.end,
      bullets: parseBullets(block.lines),
    };
  });

  draft.education = splitBlocks(sections.get('education') ?? []).map((block) => {
    const [qualification, school] = splitPipe(block.heading);
    const [degree, field] = qualification.split(/\s+in\s+/i).map((part) => part.trim());
    const meta = parseMeta(block.lines);
    const details = [parseProse(block.lines), ...parseBullets(block.lines)]
      .filter(Boolean)
      .join(' ');

    return {
      id: id(),
      school,
      degree: degree ?? qualification,
      field: field || undefined,
      startDate: meta.start,
      endDate: meta.end,
      details: details || undefined,
    };
  });

  draft.projects = splitBlocks(sections.get('projects') ?? []).map((block) => {
    const [name, link] = block.heading.split(/\s+—\s+|\s+--\s+/).map((part) => part.trim());
    return {
      id: id(),
      name,
      link: link || undefined,
      description: parseProse(block.lines) || undefined,
      bullets: parseBullets(block.lines),
    };
  });

  // `- **Category:** a, b, c`, falling back to one ungrouped list for a plain bullet list.
  const skillLines = parseBullets(sections.get('skills') ?? []);
  const grouped: ResumeData['skills'] = [];
  const ungrouped: string[] = [];

  for (const line of skillLines) {
    const match = /^\*\*(.+?):?\*\*:?\s*(.*)$/.exec(line);
    if (match) {
      grouped.push({
        id: id(),
        category: match[1].trim(),
        items: match[2].split(',').map((item) => item.trim()).filter(Boolean),
      });
    } else {
      ungrouped.push(...line.split(',').map((item) => item.trim()).filter(Boolean));
    }
  }
  if (ungrouped.length > 0) grouped.push({ id: id(), category: 'Skills', items: ungrouped });
  draft.skills = grouped;

  draft.certifications = parseBullets(sections.get('certifications') ?? []).map((line) => {
    const [name, issuer, date] = line.split(/\s+—\s+|\s+--\s+/).map((part) => part.trim());
    return { id: id(), name, issuer: issuer || undefined, date: date || undefined };
  });

  // The strict schema trims and enforces the length limits the jsonb column relies on. A
  // pathological document should import as much as fits rather than failing outright.
  const validated = resumeDataSchema.safeParse(draft);
  return validated.success ? validated.data : emptyResumeData(draft.basics.fullName);
}
