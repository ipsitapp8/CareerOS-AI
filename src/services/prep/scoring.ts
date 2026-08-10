/**
 * Deterministic analysis of a spoken or typed interview answer.
 *
 * This is intentionally a transparent rubric rather than a model call: it runs with no API
 * key, returns the same result for the same input, and — most importantly for a practice
 * tool — every point it awards or withholds can be explained back to the user. The live UI
 * re-runs `analyzeAnswer` on each keystroke to drive the STAR indicators, so it also has to
 * be cheap.
 */

export interface StarCoverage {
  situation: boolean;
  task: boolean;
  action: boolean;
  result: boolean;
}

export interface AnswerMetrics {
  wordCount: number;
  fillerCount: number;
  /** Filler words as a share of total words, 0–1. */
  fillerRatio: number;
  /** Distinct quantified claims found ("cut latency 40%", "2M requests/day"). */
  quantifiedClaims: number;
  /** First-person singular ownership as a share of first-person references, 0–1. */
  ownershipRatio: number;
  /** Share of the allotted time actually used, 0–1. */
  pacing: number;
}

export interface AnswerAnalysis {
  score: number;
  starCoverage: StarCoverage;
  metrics: AnswerMetrics;
  /** Ordered, most-important-first. Empty only for a genuinely strong answer. */
  feedback: string[];
}

export interface AnalyzeOptions {
  /** Seconds the candidate actually spent. */
  durationSeconds: number;
  /** Seconds they were allowed. */
  secondsAllowed: number;
}

/**
 * Cue phrases for each STAR component. These match how people actually narrate, not the
 * literal words "situation" or "task" — an answer is credited for *doing* the thing.
 */
const STAR_CUES: Record<keyof StarCoverage, RegExp> = {
  situation:
    // Scene-setting takes several shapes: a time marker ("when I…"), a place marker
    // ("At Northwind, our…"), a possessive state-of-the-world ("our checkout page was…"),
    // or an explicit problem statement. Matching only the first of these missed most
    // naturally-told answers.
    new RegExp(
      [
        /\b(when|while) (i|we)\b/,
        /\bat the time\b/,
        /\bback (when|at)\b/,
        /\bat [A-Z][\w&.-]+,? (our|we|the|i|they)\b/,
        /\b(we|our \w+|the \w+|my \w+) (was|were|had|kept|used to)\b/,
        /\bthe (situation|context|problem|issue|challenge|setup) was\b/,
        /\bi was working\b/,
        /\bduring (my|our|a)\b/,
        /\bin my (last|previous|current|first)\b/,
        /\bfaced with\b/,
        /\bwe (had|inherited) a\b/,
      ]
        .map((r) => r.source)
        .join('|'),
      'i'
    ),
  task:
    /\b(my (job|task|goal|role|responsibility)|i was (responsible|asked|tasked|brought in)|needed to|i had to|we had to|the goal was|i owned|was expected to)\b/i,
  action:
    /\b(so i|i (built|led|designed|implemented|created|migrated|refactored|automated|proposed|introduced|rewrote|shipped|set up|reached out|decided|started|organized|negotiated|debugged|profiled|prioritized)|i then|what i did|my approach|i worked with)\b/i,
  result:
    /\b(as a result|which (reduced|increased|improved|cut|saved|led to)|resulted in|ended up|the (result|outcome|impact) was|we (shipped|launched|saw|hit)|this (meant|allowed|enabled)|since then|ultimately)\b/i,
};

/** Verbal padding. Multi-word entries are matched before single words so they aren't double counted. */
const FILLER_PATTERNS = [
  /\byou know\b/gi,
  /\bsort of\b/gi,
  /\bkind of\b/gi,
  /\bi mean\b/gi,
  /\bor whatever\b/gi,
  /\bstuff like that\b/gi,
  /\bum+\b/gi,
  /\buh+\b/gi,
  /\berm+\b/gi,
  /\bbasically\b/gi,
  /\bactually\b/gi,
  /\bliterally\b/gi,
  /\bhonestly\b/gi,
  /\bobviously\b/gi,
  /\bjust\b/gi,
];

/** A number attached to a unit — the shape of a real, checkable result claim. */
const QUANTIFIED =
  /\b\d+(?:[.,]\d+)?\s*(?:%|percent|x\b|k\b|m\b|bn\b|million|billion|users|customers|requests|queries|engineers|people|teams|hours|days|weeks|months|minutes|seconds|ms\b|s\b|gb\b|tb\b|qps\b|rps\b)/gi;

const FIRST_PERSON_SINGULAR = /\bi\b|\bmy\b|\bmine\b/gi;
const FIRST_PERSON_PLURAL = /\bwe\b|\bour\b|\bours\b/gi;

/** Word counts that read as a well-paced spoken answer. */
const MIN_SUBSTANTIAL_WORDS = 60;
const IDEAL_MIN_WORDS = 110;
const IDEAL_MAX_WORDS = 280;
const RAMBLING_WORDS = 400;

/** Point allocation. Sums to 100. */
const POINTS = {
  perStarComponent: 12, // 48 total
  quantifiedResult: 16,
  length: 14,
  ownership: 10,
  pacing: 12,
} as const;

const FILLER_PENALTY_MAX = 14;
/** Filler above this share of words starts costing points. */
const FILLER_TOLERANCE = 0.02;

function countMatches(text: string, pattern: RegExp): number {
  return text.match(pattern)?.length ?? 0;
}

export function detectStarCoverage(answer: string): StarCoverage {
  return {
    situation: STAR_CUES.situation.test(answer),
    task: STAR_CUES.task.test(answer),
    action: STAR_CUES.action.test(answer),
    result: STAR_CUES.result.test(answer),
  };
}

export function countFillers(answer: string): number {
  // Longest patterns first so "you know" isn't also counted as separate words.
  let remaining = answer;
  let total = 0;

  for (const pattern of FILLER_PATTERNS) {
    const matches = remaining.match(pattern);
    if (matches) {
      total += matches.length;
      remaining = remaining.replace(pattern, ' ');
    }
  }

  return total;
}

/** Distinct quantified claims, de-duplicated so "40%" repeated three times counts once. */
export function countQuantifiedClaims(answer: string): number {
  const matches = answer.match(QUANTIFIED) ?? [];
  return new Set(matches.map((m) => m.toLowerCase().replace(/\s+/g, ''))).size;
}

function scoreLength(wordCount: number): number {
  if (wordCount === 0) return 0;
  if (wordCount < MIN_SUBSTANTIAL_WORDS) {
    // Partial credit, scaled toward the substantial threshold.
    return Math.round((wordCount / MIN_SUBSTANTIAL_WORDS) * POINTS.length * 0.5);
  }
  if (wordCount < IDEAL_MIN_WORDS) {
    const progress = (wordCount - MIN_SUBSTANTIAL_WORDS) / (IDEAL_MIN_WORDS - MIN_SUBSTANTIAL_WORDS);
    return Math.round(POINTS.length * (0.5 + 0.5 * progress));
  }
  if (wordCount <= IDEAL_MAX_WORDS) return POINTS.length;
  if (wordCount >= RAMBLING_WORDS) return Math.round(POINTS.length * 0.4);

  const overrun = (wordCount - IDEAL_MAX_WORDS) / (RAMBLING_WORDS - IDEAL_MAX_WORDS);
  return Math.round(POINTS.length * (1 - 0.6 * overrun));
}

function scorePacing(pacing: number): number {
  // Using well under a third of the time usually means an underdeveloped answer; running
  // right to the buzzer usually means it never landed.
  if (pacing <= 0) return 0;
  if (pacing < 0.3) return Math.round(POINTS.pacing * 0.35);
  if (pacing <= 0.85) return POINTS.pacing;
  if (pacing < 1) return Math.round(POINTS.pacing * 0.7);
  return Math.round(POINTS.pacing * 0.5);
}

/**
 * Scores one answer and produces targeted feedback.
 *
 * A skipped or empty answer scores 0 rather than being scored as a very short answer, so
 * skipping is never accidentally rewarded over attempting.
 */
export function analyzeAnswer(answer: string, options: AnalyzeOptions): AnswerAnalysis {
  const trimmed = answer.trim();
  const words = trimmed ? trimmed.split(/\s+/) : [];
  const wordCount = words.length;

  const starCoverage = detectStarCoverage(trimmed);
  const fillerCount = countFillers(trimmed);
  const quantifiedClaims = countQuantifiedClaims(trimmed);

  const singular = countMatches(trimmed, FIRST_PERSON_SINGULAR);
  const plural = countMatches(trimmed, FIRST_PERSON_PLURAL);
  const ownershipRatio = singular + plural === 0 ? 0 : singular / (singular + plural);

  const secondsAllowed = Math.max(1, options.secondsAllowed);
  const pacing = Math.max(0, options.durationSeconds) / secondsAllowed;

  const fillerRatio = wordCount === 0 ? 0 : fillerCount / wordCount;

  const metrics: AnswerMetrics = {
    wordCount,
    fillerCount,
    fillerRatio: Math.round(fillerRatio * 1000) / 1000,
    quantifiedClaims,
    ownershipRatio: Math.round(ownershipRatio * 100) / 100,
    pacing: Math.round(pacing * 100) / 100,
  };

  if (wordCount === 0) {
    return {
      score: 0,
      starCoverage,
      metrics,
      feedback: ['No answer was given. Even a brief structured attempt scores better than a skip.'],
    };
  }

  const starHits = Object.values(starCoverage).filter(Boolean).length;

  let score = starHits * POINTS.perStarComponent;
  score += quantifiedClaims > 0 ? POINTS.quantifiedResult : 0;
  score += scoreLength(wordCount);
  score += Math.round(POINTS.ownership * Math.min(1, ownershipRatio / 0.6));
  score += scorePacing(pacing);
  score -= Math.round(
    Math.min(1, Math.max(0, fillerRatio - FILLER_TOLERANCE) / 0.08) * FILLER_PENALTY_MAX
  );

  return {
    score: Math.max(0, Math.min(100, Math.round(score))),
    starCoverage,
    metrics,
    feedback: buildFeedback({ starCoverage, metrics }),
  };
}

function buildFeedback({
  starCoverage,
  metrics,
}: {
  starCoverage: StarCoverage;
  metrics: AnswerMetrics;
}): string[] {
  const notes: string[] = [];

  const missing = (
    Object.entries(starCoverage) as [keyof StarCoverage, boolean][]
  ).filter(([, present]) => !present);

  if (missing.length > 0) {
    const labels: Record<keyof StarCoverage, string> = {
      situation: 'set the scene (where, when, who)',
      task: 'state what you specifically had to do',
      action: 'walk through the steps you personally took',
      result: 'close with what changed because of it',
    };
    notes.push(
      `Missing ${missing.map(([key]) => key.toUpperCase()).join(', ')} — ${missing
        .map(([key]) => labels[key])
        .join('; ')}.`
    );
  }

  if (metrics.quantifiedClaims === 0) {
    notes.push(
      'No numbers. Anchor the outcome to something measurable — "cut review time from 3 days to 4 hours" lands far harder than "made it faster".'
    );
  }

  if (metrics.wordCount < MIN_SUBSTANTIAL_WORDS) {
    notes.push('Too short to be convincing. Aim for 110–280 words — roughly 60–90 seconds spoken.');
  } else if (metrics.wordCount > RAMBLING_WORDS) {
    notes.push('This runs long. Cut the setup and get to your actions sooner; interviewers tune out.');
  }

  if (metrics.fillerRatio > 0.05) {
    notes.push(
      `Filler words made up ${Math.round(metrics.fillerRatio * 100)}% of this answer. A deliberate pause reads as more confident than "basically" or "just".`
    );
  }

  if (metrics.ownershipRatio < 0.4) {
    notes.push(
      'Mostly "we", rarely "I". Interviewers are assessing you, not your team — be explicit about your own contribution.'
    );
  }

  if (metrics.pacing < 0.3) {
    notes.push('You finished well early. There was room to add a concrete example or the follow-through.');
  } else if (metrics.pacing >= 1) {
    notes.push('You ran out of time. Lead with the outcome, then back-fill the detail.');
  }

  return notes;
}

/**
 * Overall session score: the mean of the per-answer scores, with skipped questions counted
 * as zero. Skips have to count, or skipping everything hard would produce a perfect score.
 */
export function calculateSessionScore(answerScores: number[]): number {
  if (answerScores.length === 0) return 0;
  const total = answerScores.reduce((sum, value) => sum + value, 0);
  return Math.round(total / answerScores.length);
}

/** Plain-language banding for the session report. */
export function scoreBand(score: number): { label: string; tone: 'strong' | 'solid' | 'developing' | 'weak' } {
  if (score >= 80) return { label: 'Interview ready', tone: 'strong' };
  if (score >= 65) return { label: 'Solid, with gaps', tone: 'solid' };
  if (score >= 45) return { label: 'Developing', tone: 'developing' };
  return { label: 'Needs work', tone: 'weak' };
}
