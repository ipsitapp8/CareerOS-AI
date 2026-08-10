export type Difficulty = 'warmup' | 'standard' | 'hard';

export interface Question {
  text: string;
  difficulty: Difficulty;
  /** Broad theme, used to spread a session across different territory. */
  theme: 'ownership' | 'conflict' | 'failure' | 'craft' | 'ambiguity' | 'impact' | 'growth';
}

/**
 * Behavioural question bank.
 *
 * These are deliberately the open-ended, STAR-shaped questions that the scoring rubric can
 * actually assess. Trivia and role-specific technical questions are out of scope: a
 * deterministic scorer cannot judge whether an answer about consistent hashing is correct,
 * and pretending otherwise would make the score meaningless.
 */
const QUESTION_BANK: Question[] = [
  // --- Warmup ---
  { text: 'Walk me through your background and what led you to apply for this role.', difficulty: 'warmup', theme: 'growth' },
  { text: 'Tell me about a project you are genuinely proud of. What was your role in it?', difficulty: 'warmup', theme: 'ownership' },
  { text: 'What kind of work do you want to be doing more of, and why?', difficulty: 'warmup', theme: 'growth' },
  { text: 'Describe a time you learned something new quickly because a project demanded it.', difficulty: 'warmup', theme: 'growth' },
  { text: 'What is something you have built that you would happily rewrite today? Why?', difficulty: 'warmup', theme: 'craft' },

  // --- Standard ---
  { text: 'Tell me about a time you disagreed with a teammate on a technical decision. How did it resolve?', difficulty: 'standard', theme: 'conflict' },
  { text: 'Describe a project that did not go to plan. What happened, and what did you do about it?', difficulty: 'standard', theme: 'failure' },
  { text: 'Tell me about a time you had to deliver with incomplete or changing requirements.', difficulty: 'standard', theme: 'ambiguity' },
  { text: 'Describe a situation where you improved something nobody asked you to improve.', difficulty: 'standard', theme: 'ownership' },
  { text: 'Tell me about a time you had to give difficult feedback to someone you worked with.', difficulty: 'standard', theme: 'conflict' },
  { text: 'Describe the hardest bug you have tracked down. How did you approach it?', difficulty: 'standard', theme: 'craft' },
  { text: 'Tell me about a time you had to say no, or push back on a deadline or scope.', difficulty: 'standard', theme: 'conflict' },
  { text: 'Describe a piece of work where you had to balance speed against quality. Where did you land?', difficulty: 'standard', theme: 'craft' },
  { text: 'Tell me about a time you took on something clearly outside your job description.', difficulty: 'standard', theme: 'ownership' },
  { text: 'Describe how you brought a project from a vague idea to something shipped.', difficulty: 'standard', theme: 'ambiguity' },
  { text: 'Tell me about a decision you made with incomplete information. How did you decide?', difficulty: 'standard', theme: 'ambiguity' },
  { text: 'Describe a time your work measurably changed a number the business cared about.', difficulty: 'standard', theme: 'impact' },

  // --- Hard ---
  { text: 'Tell me about the most significant mistake you have made professionally. What was the fallout, and what changed afterwards?', difficulty: 'hard', theme: 'failure' },
  { text: 'Describe a time you were wrong about something you had argued for publicly. How did you handle it?', difficulty: 'hard', theme: 'failure' },
  { text: 'Tell me about a time you inherited a system you did not understand and had to make it better anyway.', difficulty: 'hard', theme: 'ambiguity' },
  { text: 'Describe a situation where doing the right thing was going to make you unpopular.', difficulty: 'hard', theme: 'conflict' },
  { text: 'Tell me about a time you had to influence a decision without any authority to make it.', difficulty: 'hard', theme: 'conflict' },
  { text: 'Describe the trade-off you have made that you are least comfortable with in hindsight.', difficulty: 'hard', theme: 'craft' },
  { text: 'Tell me about a time you shipped something that failed. How far did you take the post-mortem?', difficulty: 'hard', theme: 'failure' },
  { text: 'Describe how you have changed the way a team works, not just what you personally built.', difficulty: 'hard', theme: 'impact' },
];

/** Difficulties a session at a given level may draw from, hardest intent first. */
const DIFFICULTY_POOL: Record<Difficulty, Difficulty[]> = {
  warmup: ['warmup'],
  standard: ['standard', 'warmup'],
  hard: ['hard', 'standard'],
};

/**
 * Small deterministic string hash (FNV-1a). Used to seed selection so a given session id
 * always yields the same questions — a report can be reopened and still make sense.
 */
function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Mulberry32 — a tiny seeded PRNG, so shuffling is reproducible from the seed. */
function seededRandom(seed: number) {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Picks the questions for a session.
 *
 * Selection is seeded so it is reproducible, and prefers spreading across themes before
 * repeating one — five consecutive "tell me about a conflict" questions would make for a
 * poor practice run even though each is individually valid.
 *
 * @param seed  Stable per-session value (the session id).
 * @param count How many questions to return; capped by the available pool.
 */
export function selectQuestions(seed: string, difficulty: Difficulty, count: number): string[] {
  const allowed = new Set(DIFFICULTY_POOL[difficulty]);
  const pool = QUESTION_BANK.filter((q) => allowed.has(q.difficulty));
  const random = seededRandom(hashSeed(seed));
  const shuffled = shuffle(pool, random);

  const wanted = Math.max(1, Math.min(count, shuffled.length));
  const chosen: Question[] = [];
  const usedThemes = new Set<string>();

  // First pass: one question per theme, keeping the session varied.
  for (const question of shuffled) {
    if (chosen.length === wanted) break;
    if (usedThemes.has(question.theme)) continue;
    chosen.push(question);
    usedThemes.add(question.theme);
  }

  // Second pass: top up from whatever is left once every theme is represented.
  for (const question of shuffled) {
    if (chosen.length === wanted) break;
    if (chosen.includes(question)) continue;
    chosen.push(question);
  }

  return chosen.map((q) => q.text);
}

/** Total questions available at a difficulty — the UI uses this to cap its selector. */
export function availableQuestionCount(difficulty: Difficulty): number {
  const allowed = new Set(DIFFICULTY_POOL[difficulty]);
  return QUESTION_BANK.filter((q) => allowed.has(q.difficulty)).length;
}
