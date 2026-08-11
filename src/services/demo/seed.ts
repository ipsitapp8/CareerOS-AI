import { db } from '../../db';
import {
  companies,
  applications,
  contacts,
  interviews,
  resumes,
  aiAnalyses,
  mockSessions,
  mockAnswers,
  coverLetters,
} from '../../db/schema';
import { eq } from 'drizzle-orm';
import { analyzeAnswer, calculateSessionScore } from '../prep/scoring';
import { parseMarkdownToResumeData } from '../resume/import';

/**
 * Populates a realistic, fully-formed workspace for one user.
 *
 * A portfolio app that opens on an empty board tells the visitor nothing, so this exists to
 * make the first screen representative: a pipeline with movement, interviews on the
 * calendar, a resume with an analysis attached, and a completed mock interview.
 *
 * Dates are all relative to now, so the calendar and the eight-week trend stay populated no
 * matter when the seed is run.
 */

const DAY = 24 * 60 * 60 * 1000;

function daysAgo(days: number) {
  return new Date(Date.now() - days * DAY);
}

function daysAhead(days: number) {
  return new Date(Date.now() + days * DAY);
}

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

interface SeedCompany {
  name: string;
  website: string;
  notes: string;
  contacts: { name: string; role: string; email: string }[];
  applications: {
    jobTitle: string;
    stage: 'wishlist' | 'applied' | 'interviewing' | 'offer' | 'rejected';
    salaryRange?: string;
    referralInfo?: string;
    createdDaysAgo: number;
    targetInDays?: number;
  }[];
}

const SEED_DATA: SeedCompany[] = [
  {
    name: 'Stripe',
    website: 'https://stripe.com',
    notes:
      '## Notes\n- Payments infra, strong engineering brand.\n- Interview loop is known to be systems-design heavy.\n- Referral from Priya could skip the initial screen.',
    contacts: [{ name: 'Priya Raman', role: 'Staff Engineer', email: 'priya@example.com' }],
    applications: [
      { jobTitle: 'Backend Engineer', stage: 'interviewing', salaryRange: '$150k – $190k', referralInfo: 'Referred by Priya Raman', createdDaysAgo: 38, targetInDays: 4 },
    ],
  },
  {
    name: 'Vercel',
    website: 'https://vercel.com',
    notes: '## Notes\n- Next.js maintainers; would be working close to the framework itself.\n- Take-home was a small Next app — went well.',
    contacts: [{ name: 'Daniel Ortiz', role: 'Engineering Manager', email: 'daniel@example.com' }],
    applications: [
      { jobTitle: 'Frontend Engineer', stage: 'interviewing', salaryRange: '$140k – $175k', createdDaysAgo: 31, targetInDays: 2 },
      { jobTitle: 'Developer Experience Engineer', stage: 'rejected', createdDaysAgo: 52 },
    ],
  },
  {
    name: 'Linear',
    website: 'https://linear.app',
    notes: '## Notes\n- Small team, very high craft bar.\n- They care a lot about interaction detail — lead with the UI work.',
    contacts: [{ name: 'Mei Chen', role: 'Product Engineer', email: 'mei@example.com' }],
    applications: [
      { jobTitle: 'Product Engineer', stage: 'offer', salaryRange: '$160k – $200k', createdDaysAgo: 45, targetInDays: 7 },
    ],
  },
  {
    name: 'Figma',
    website: 'https://figma.com',
    notes: '## Notes\n- Rendering/canvas work is the interesting part here.\n- Waiting to hear back after the recruiter screen.',
    contacts: [],
    applications: [
      { jobTitle: 'Senior Software Engineer', stage: 'applied', salaryRange: '$170k – $210k', createdDaysAgo: 12 },
    ],
  },
  {
    name: 'Notion',
    website: 'https://notion.so',
    notes: '## Notes\n- Applied through the careers page, no referral yet.',
    contacts: [],
    applications: [
      { jobTitle: 'Full-Stack Engineer', stage: 'applied', createdDaysAgo: 19 },
      { jobTitle: 'Platform Engineer', stage: 'rejected', createdDaysAgo: 47 },
    ],
  },
  {
    name: 'Anthropic',
    website: 'https://anthropic.com',
    notes: '## Notes\n- Dream role. Need to sharpen the distributed-systems story before applying.',
    contacts: [],
    applications: [
      { jobTitle: 'Product Engineer', stage: 'wishlist', createdDaysAgo: 6 },
    ],
  },
  {
    name: 'Ramp',
    website: 'https://ramp.com',
    notes: '## Notes\n- Fast-moving fintech. Worth a look once the current loops resolve.',
    contacts: [],
    applications: [
      { jobTitle: 'Software Engineer, Growth', stage: 'wishlist', createdDaysAgo: 3 },
      { jobTitle: 'Backend Engineer', stage: 'applied', createdDaysAgo: 26 },
    ],
  },
];

const SAMPLE_RESUME = `# Alex Morgan
Senior Software Engineer · alex.morgan@example.com · github.com/alexmorgan

## Summary
Product-minded engineer with 6 years building and operating web platforms. Comfortable
owning a feature from schema to interaction detail.

## Experience

### Senior Software Engineer — Northwind (2022–present)
- Led the migration from a monolithic Rails app to a TypeScript and Next.js frontend,
  cutting p95 page load from 3.1s to 1.2s across 40k daily users.
- Designed the PostgreSQL schema and Redis read-through cache now serving 2 million
  requests per day at 99.97% availability.
- Built the CI pipeline that dropped median deploy time from 45 minutes to 6.

### Software Engineer — Bright Labs (2019–2022)
- Shipped the billing integration that unlocked self-serve signup, adding 18% ARR in
  two quarters.
- Automated the manual QA checklist into a Playwright suite, catching 30+ regressions
  before release.

## Skills
TypeScript, React, Next.js, Node.js, PostgreSQL, Redis, Docker, AWS, CI/CD, system design
`;

/**
 * A posting attached to the applications in play, so the keyword gap and cover letter both
 * have something real to work from the moment the sample workspace loads. Written to overlap
 * with SAMPLE_RESUME in some places and deliberately not in others — a gap view where
 * everything already matches demonstrates nothing.
 */
const SAMPLE_JOB_DESCRIPTION = `Senior Backend Engineer

We are looking for a senior backend engineer to own the services behind our payments
platform.

What you will do:
- Design and build services in TypeScript and Node.js
- Own our PostgreSQL schemas and the Redis caching layer in front of them
- Deploy and operate on AWS using Terraform and Kubernetes
- Instrument what you ship: we care about observability and on-call quality

What we are looking for:
- 5+ years building production backends at scale
- Strong system design judgement and a bias toward simple solutions
- Experience with GraphQL and event-driven architectures
- Comfortable with incident response and writing the post-mortem afterwards`;

/** Matches what the parser would have extracted, so the demo mirrors the real flow. */
const SAMPLE_JOB_SKILLS = [
  'typescript', 'node.js', 'postgresql', 'redis', 'aws', 'terraform', 'kubernetes',
  'observability', 'on-call', 'system design', 'graphql', 'event driven',
  'incident response', 'scalability',
];

const SAMPLE_COVER_LETTER = `Dear Stripe hiring team,

I am writing to apply for the Backend Engineer role. My background lines up closely with
what you are asking for, particularly TypeScript, Node.js, PostgreSQL and Redis at
production scale.

At Northwind I led the migration from a monolithic Rails app to a TypeScript and Next.js
stack, which cut p95 page load from 3.1s to 1.2s across 40,000 daily users. The part I am
proudest of is less visible: the PostgreSQL schema and Redis read-through cache behind it
now serve two million requests a day at 99.97% availability.

What draws me to Stripe specifically is [name something concrete: a product decision, a
technical problem they have written about, something a person there said]. Generic praise is
obvious, so replace this sentence with something only someone who looked would write.

I would welcome the chance to talk it through.

Best regards,
Alex Morgan`;

const SAMPLE_MOCK_ANSWERS = [
  `At Northwind our checkout page was taking over three seconds to load and support tickets about abandoned carts were climbing. I was responsible for owning the fix end to end. I profiled the render path and found we were shipping the entire product catalogue to the client on first paint. I moved the catalogue behind a paginated API, added a Redis read-through cache, and split the bundle so the checkout route stopped importing the admin components. As a result p95 load time went from 3.1 seconds to 1.2, and cart abandonment dropped 14% over the following month.`,
  `We had two engineers who disagreed about whether to adopt a shared component library. My goal was to get to a decision without it becoming a standoff. So I asked each of them to write a one-page case, then I prototyped both approaches on the same screen so we were comparing something real instead of arguing in the abstract. The prototype showed the library saved about 30% of the markup but cost us flexibility on two screens that mattered. We adopted it with a documented escape hatch. Both engineers signed off, and the debate stopped recurring in standup.`,
  `I shipped a migration that dropped a column I believed was unused. It turned out a nightly finance job read it, and that job failed silently for two days. When I found out I paged myself, restored the column from the backup, and backfilled the missing rows within about four hours. Then I wrote the post-mortem. The real fix was not "be more careful" — we had no way to know what read a column. I added query logging on the reporting replica so we could see actual consumers before any future drop. We have not repeated it since.`,
];

/** Removes every row this seeder creates for a user, leaving their account intact. */
export async function resetDemoData(userId: string) {
  // Ordered so foreign keys are satisfied: companies use ON DELETE RESTRICT from
  // applications, so applications must go first.
  await db.delete(mockSessions).where(eq(mockSessions.userId, userId));
  await db.delete(coverLetters).where(eq(coverLetters.userId, userId));
  await db.delete(aiAnalyses).where(eq(aiAnalyses.userId, userId));
  await db.delete(interviews).where(eq(interviews.userId, userId));
  await db.delete(applications).where(eq(applications.userId, userId));
  await db.delete(contacts).where(eq(contacts.userId, userId));
  await db.delete(companies).where(eq(companies.userId, userId));
  await db.delete(resumes).where(eq(resumes.userId, userId));
}

export interface SeedResult {
  companies: number;
  applications: number;
  interviews: number;
  contacts: number;
  resumes: number;
  mockSessions: number;
  coverLetters: number;
}

/**
 * Replaces the user's workspace with the sample dataset.
 *
 * Runs in a single transaction: a partially-seeded workspace would be worse than an empty
 * one, since the user would have no clear way to tell which half is real.
 */
export async function seedDemoData(userId: string): Promise<SeedResult> {
  await resetDemoData(userId);

  return db.transaction(async (tx) => {
    const result: SeedResult = {
      companies: 0,
      applications: 0,
      interviews: 0,
      contacts: 0,
      resumes: 0,
      mockSessions: 0,
      coverLetters: 0,
    };

    const applicationIds: { id: string; stage: string; jobTitle: string }[] = [];

    for (const company of SEED_DATA) {
      const [companyRow] = await tx
        .insert(companies)
        .values({
          userId,
          name: company.name,
          website: company.website,
          notes: company.notes,
        })
        .returning({ id: companies.id });
      result.companies += 1;

      for (const contact of company.contacts) {
        await tx.insert(contacts).values({
          userId,
          companyId: companyRow.id,
          name: contact.name,
          role: contact.role,
          email: contact.email,
        });
        result.contacts += 1;
      }

      for (const [index, app] of company.applications.entries()) {
        const createdAt = daysAgo(app.createdDaysAgo);
        const [appRow] = await tx
          .insert(applications)
          .values({
            userId,
            companyId: companyRow.id,
            jobTitle: app.jobTitle,
            jobUrl: `${company.website}/careers`,
            salaryRange: app.salaryRange ?? null,
            stage: app.stage,
            position: index,
            referralInfo: app.referralInfo ?? null,
            targetDate: app.targetInDays ? isoDate(daysAhead(app.targetInDays)) : null,
            // Only the roles actually in play carry a posting, which is how a real workspace
            // looks — nobody pastes the description for something still on the wishlist.
            jobDescription: app.stage === 'wishlist' ? null : SAMPLE_JOB_DESCRIPTION,
            extractedSkills: app.stage === 'wishlist' ? null : SAMPLE_JOB_SKILLS,
            createdAt,
            updatedAt: createdAt,
          })
          .returning({ id: applications.id });

        result.applications += 1;
        applicationIds.push({ id: appRow.id, stage: app.stage, jobTitle: app.jobTitle });
      }
    }

    // Interview rounds for anything currently in play, spread across past and future.
    const active = applicationIds.filter((a) => a.stage === 'interviewing' || a.stage === 'offer');
    const rounds = [
      { name: 'Recruiter screen', offset: -14, status: 'completed' as const },
      { name: 'Technical phone screen', offset: -7, status: 'completed' as const },
      { name: 'System design', offset: 2, status: 'scheduled' as const },
      { name: 'Team match & values', offset: 5, status: 'scheduled' as const },
    ];

    for (const [index, app] of active.entries()) {
      for (const round of rounds.slice(0, index === 0 ? 4 : 2)) {
        await tx.insert(interviews).values({
          userId,
          applicationId: app.id,
          roundName: round.name,
          scheduledAt: round.offset < 0 ? daysAgo(-round.offset) : daysAhead(round.offset),
          interviewerNames: ['Priya Raman', 'Daniel Ortiz'].slice(0, (index % 2) + 1),
          notes:
            round.status === 'completed'
              ? 'Went well. They pushed hard on trade-offs around caching invalidation.'
              : null,
          status: round.status,
        });
        result.interviews += 1;
      }
    }

    // A resume plus an analysis against the strongest application. Seeded with structured
    // `data` as well as Markdown so the sample resume opens straight into the visual builder
    // — parsed from the same Markdown rather than duplicated, so the two cannot disagree.
    const [resumeRow] = await tx
      .insert(resumes)
      .values({
        userId,
        title: 'Senior Engineer — 2026',
        content: SAMPLE_RESUME,
        data: parseMarkdownToResumeData(SAMPLE_RESUME),
        template: 'modern',
        accentColor: '#0f766e',
        isActive: true,
      })
      .returning({ id: resumes.id });
    result.resumes += 1;

    if (applicationIds.length > 0) {
      const target = active[0] ?? applicationIds[0];
      await tx.insert(aiAnalyses).values({
        userId,
        resumeId: resumeRow.id,
        applicationId: target.id,
        matchScore: 82,
        missingKeywords: ['kubernetes', 'graphql', 'terraform'],
        suggestions: `### Tailoring for ${target.jobTitle}\n\nStrong coverage of the core stack. Two gaps worth closing:\n\n1. **Infrastructure depth.** The posting leans on Kubernetes and Terraform; your experience is framed around Docker and CI. If you have touched either, name them explicitly.\n2. **Lead with the migration.** The Rails-to-Next migration is the strongest story here and it is currently the third bullet. Move it into the summary.`,
      });

      // A drafted cover letter against the same application, left with its bracketed prompt
      // intact — that is what a real generated draft looks like before the user edits it.
      await tx.insert(coverLetters).values({
        userId,
        applicationId: target.id,
        resumeId: resumeRow.id,
        tone: 'professional',
        content: SAMPLE_COVER_LETTER,
        createdAt: daysAgo(3),
      });
      result.coverLetters += 1;
    }

    // A completed mock interview, scored through the same rubric as a live session so the
    // report is genuinely consistent with what a real run produces.
    const [sessionRow] = await tx
      .insert(mockSessions)
      .values({
        userId,
        applicationId: active[0]?.id ?? null,
        roleLabel: active[0] ? `${active[0].jobTitle} at Stripe` : 'General interview',
        difficulty: 'standard',
        status: 'completed',
        questionCount: SAMPLE_MOCK_ANSWERS.length,
        secondsPerQuestion: 120,
        questions: [
          'Describe a time your work measurably changed a number the business cared about.',
          'Tell me about a time you disagreed with a teammate on a technical decision. How did it resolve?',
          'Tell me about the most significant mistake you have made professionally. What was the fallout, and what changed afterwards?',
        ],
        startedAt: daysAgo(2),
        completedAt: daysAgo(2),
      })
      .returning({ id: mockSessions.id, questions: mockSessions.questions });
    result.mockSessions += 1;

    const scores: number[] = [];
    for (const [index, answer] of SAMPLE_MOCK_ANSWERS.entries()) {
      const durationSeconds = 95 + index * 8;
      const analysis = analyzeAnswer(answer, { durationSeconds, secondsAllowed: 120 });
      scores.push(analysis.score);

      await tx.insert(mockAnswers).values({
        sessionId: sessionRow.id,
        questionIndex: index,
        question: sessionRow.questions[index],
        answer,
        durationSeconds,
        skipped: false,
        score: analysis.score,
        starCoverage: analysis.starCoverage,
        feedback: analysis.feedback,
      });
    }

    await tx
      .update(mockSessions)
      .set({ overallScore: calculateSessionScore(scores) })
      .where(eq(mockSessions.id, sessionRow.id));

    return result;
  });
}
