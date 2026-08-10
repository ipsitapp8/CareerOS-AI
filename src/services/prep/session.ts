import { db } from '../../db';
import { mockSessions, mockAnswers, applications, companies } from '../../db/schema';
import { eq, and, desc, asc } from 'drizzle-orm';
import { z } from 'zod';
import { AppError } from '../../lib/errors';
import { selectQuestions, availableQuestionCount, type Difficulty } from './questions';
import { analyzeAnswer, calculateSessionScore } from './scoring';

export const MIN_QUESTIONS = 3;
export const MAX_QUESTIONS = 8;
export const SECONDS_CHOICES = [60, 90, 120, 180, 300] as const;

export const startSessionSchema = z.object({
  applicationId: z.uuid().optional().nullable(),
  roleLabel: z.string().trim().min(1, 'Role is required').max(255).optional(),
  difficulty: z.enum(['warmup', 'standard', 'hard']).default('standard'),
  questionCount: z.number().int().min(MIN_QUESTIONS).max(MAX_QUESTIONS).default(5),
  secondsPerQuestion: z
    .number()
    .int()
    .refine((value) => (SECONDS_CHOICES as readonly number[]).includes(value), {
      message: `secondsPerQuestion must be one of ${SECONDS_CHOICES.join(', ')}`,
    })
    .default(120),
});

export type StartSessionInput = z.infer<typeof startSessionSchema>;

export const submitAnswerSchema = z.object({
  questionIndex: z.number().int().min(0),
  answer: z.string().max(20_000, 'Answer is too long').default(''),
  durationSeconds: z.number().int().min(0).max(3600),
  skipped: z.boolean().default(false),
});

export type SubmitAnswerInput = z.infer<typeof submitAnswerSchema>;

/**
 * Starts a session.
 *
 * Questions are chosen once, here, and frozen onto the row. Re-deriving them on each read
 * would mean a change to the question bank silently rewrote the meaning of past reports.
 */
export async function startSession(userId: string, input: StartSessionInput) {
  let roleLabel = input.roleLabel?.trim() || 'General interview';

  // A session can be tied to an application; if it is, the role label comes from that
  // application rather than being trusted from the client.
  if (input.applicationId) {
    const [app] = await db
      .select({ jobTitle: applications.jobTitle, companyName: companies.name })
      .from(applications)
      .innerJoin(companies, eq(applications.companyId, companies.id))
      .where(and(eq(applications.id, input.applicationId), eq(applications.userId, userId)))
      .limit(1);

    if (!app) throw new AppError('NOT_FOUND', 'Job application not found');
    roleLabel = `${app.jobTitle} at ${app.companyName}`;
  }

  const difficulty = input.difficulty as Difficulty;
  const questionCount = Math.min(input.questionCount, availableQuestionCount(difficulty));

  // Insert first to obtain the id, then use that id as the selection seed so the questions
  // are reproducible from the session itself.
  const [created] = await db
    .insert(mockSessions)
    .values({
      userId,
      applicationId: input.applicationId ?? null,
      roleLabel,
      difficulty,
      questionCount,
      secondsPerQuestion: input.secondsPerQuestion,
      questions: [],
    })
    .returning();

  const questions = selectQuestions(created.id, difficulty, questionCount);

  const [session] = await db
    .update(mockSessions)
    .set({ questions })
    .where(eq(mockSessions.id, created.id))
    .returning();

  return { ...session, answers: [] };
}

/** Fetches a session with its answers, scoped to its owner. */
export async function getSession(userId: string, sessionId: string) {
  const [session] = await db
    .select()
    .from(mockSessions)
    .where(and(eq(mockSessions.id, sessionId), eq(mockSessions.userId, userId)))
    .limit(1);

  if (!session) return null;

  const answers = await db
    .select()
    .from(mockAnswers)
    .where(eq(mockAnswers.sessionId, sessionId))
    .orderBy(asc(mockAnswers.questionIndex));

  return { ...session, answers };
}

/**
 * Records and scores one answer.
 *
 * Upserts on (session_id, question_index) so a double-submit — a slow network plus an
 * impatient click — updates the existing row instead of failing on the unique constraint.
 */
export async function submitAnswer(
  userId: string,
  sessionId: string,
  input: SubmitAnswerInput
) {
  const session = await getSession(userId, sessionId);
  if (!session) throw new AppError('NOT_FOUND', 'Session not found');
  if (session.status !== 'in_progress') {
    throw new AppError('CONFLICT', 'This session has already been completed.');
  }
  if (input.questionIndex >= session.questions.length) {
    throw new AppError('VALIDATION_FAILED', 'That question does not exist in this session.');
  }

  const question = session.questions[input.questionIndex];
  const answerText = input.skipped ? '' : input.answer;

  const analysis = analyzeAnswer(answerText, {
    durationSeconds: input.durationSeconds,
    secondsAllowed: session.secondsPerQuestion,
  });

  const [record] = await db
    .insert(mockAnswers)
    .values({
      sessionId,
      questionIndex: input.questionIndex,
      question,
      answer: answerText,
      durationSeconds: input.durationSeconds,
      skipped: input.skipped,
      score: analysis.score,
      starCoverage: analysis.starCoverage,
      feedback: analysis.feedback,
    })
    .onConflictDoUpdate({
      target: [mockAnswers.sessionId, mockAnswers.questionIndex],
      set: {
        answer: answerText,
        durationSeconds: input.durationSeconds,
        skipped: input.skipped,
        score: analysis.score,
        starCoverage: analysis.starCoverage,
        feedback: analysis.feedback,
      },
    })
    .returning();

  return { answer: record, analysis };
}

/**
 * Finalises a session and computes its overall score.
 *
 * Unanswered questions count as zero — otherwise abandoning everything hard and completing
 * would produce a flattering average.
 */
export async function completeSession(userId: string, sessionId: string) {
  const session = await getSession(userId, sessionId);
  if (!session) throw new AppError('NOT_FOUND', 'Session not found');

  if (session.status === 'completed') return session;

  const scoreByIndex = new Map(session.answers.map((a) => [a.questionIndex, a.score]));
  const allScores = session.questions.map((_, index) => scoreByIndex.get(index) ?? 0);
  const overallScore = calculateSessionScore(allScores);

  const [updated] = await db
    .update(mockSessions)
    .set({ status: 'completed', completedAt: new Date(), overallScore })
    .where(and(eq(mockSessions.id, sessionId), eq(mockSessions.userId, userId)))
    .returning();

  return { ...updated, answers: session.answers };
}

/** Session history for the prep dashboard, newest first. */
export async function listSessions(userId: string, limit = 20) {
  return db
    .select({
      id: mockSessions.id,
      roleLabel: mockSessions.roleLabel,
      difficulty: mockSessions.difficulty,
      status: mockSessions.status,
      questionCount: mockSessions.questionCount,
      overallScore: mockSessions.overallScore,
      startedAt: mockSessions.startedAt,
      completedAt: mockSessions.completedAt,
    })
    .from(mockSessions)
    .where(eq(mockSessions.userId, userId))
    .orderBy(desc(mockSessions.startedAt))
    .limit(limit);
}

/** Deletes a session and, by cascade, its answers. */
export async function deleteSession(userId: string, sessionId: string) {
  const deleted = await db
    .delete(mockSessions)
    .where(and(eq(mockSessions.id, sessionId), eq(mockSessions.userId, userId)))
    .returning({ id: mockSessions.id });

  return deleted.length > 0;
}
