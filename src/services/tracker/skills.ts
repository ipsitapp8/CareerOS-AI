/**
 * The skill vocabulary the offline analysers scan for.
 *
 * Two lists, because they answer different questions. `TRACKED_SKILLS` is the fixed
 * denominator the resume score is computed against — "you mention 12 of these 20" — so it
 * has to stay short and stable, since lengthening it would silently lower every past score.
 * `JOB_POSTING_SKILLS` is the wider net used to pull requirements out of a job description,
 * where recall matters and there is no score to distort.
 */

/** Scored against by `heuristicAnalysis`. Changing this list changes every resume score. */
export const TRACKED_SKILLS = [
  'react', 'next.js', 'typescript', 'javascript', 'node.js', 'postgresql', 'sql', 'aws',
  'docker', 'kubernetes', 'python', 'ci/cd', 'agile', 'testing', 'rest api', 'graphql',
  'system design', 'scalability', 'git', 'redis',
];

/**
 * Terms recognised when parsing a job posting. Superset of {@link TRACKED_SKILLS}.
 *
 * Multi-word entries come first within each group so that "machine learning" is matched
 * before "learning" would be — see `extractSkills`, which removes each match from the text
 * as it goes.
 */
export const JOB_POSTING_SKILLS = [
  ...TRACKED_SKILLS,
  // Languages
  'go', 'golang', 'rust', 'java', 'kotlin', 'swift', 'ruby', 'php', 'c++', 'c#', 'scala',
  'elixir', 'bash',
  // Frontend
  'vue', 'angular', 'svelte', 'tailwind', 'redux', 'html', 'css', 'sass', 'webpack', 'vite',
  'react native', 'accessibility', 'web performance',
  // Backend & data
  'django', 'flask', 'fastapi', 'rails', 'spring', 'express', 'grpc', 'kafka', 'rabbitmq',
  'elasticsearch', 'mongodb', 'mysql', 'dynamodb', 'snowflake', 'spark', 'airflow', 'etl',
  'data modeling', 'microservices', 'event driven',
  // Cloud & platform
  'gcp', 'azure', 'terraform', 'ansible', 'jenkins', 'github actions', 'gitlab ci',
  'observability', 'prometheus', 'grafana', 'datadog', 'linux', 'nginx', 'serverless',
  'infrastructure as code',
  // AI/ML
  'machine learning', 'deep learning', 'pytorch', 'tensorflow', 'nlp', 'llm', 'rag',
  'computer vision', 'pandas', 'numpy',
  // Practice
  'unit testing', 'integration testing', 'code review', 'mentoring', 'scrum', 'kanban',
  'technical writing', 'stakeholder management', 'cross-functional', 'on-call',
  'incident response', 'security', 'oauth', 'authentication',
];

/**
 * Finds known skills in free text.
 *
 * Matching is whole-token so that "go" does not match inside "going" and "r" — were it ever
 * added — could not match every word containing the letter. Longer terms are tried first and
 * their matches blanked out, so "react native" is not also reported as plain "react".
 */
export function extractSkills(text: string, vocabulary = JOB_POSTING_SKILLS): string[] {
  let haystack = text.toLowerCase();
  const found: string[] = [];

  // Longest first, so a compound term claims its text before its components can.
  const ordered = [...vocabulary].sort((a, b) => b.length - a.length);

  for (const skill of ordered) {
    // The vocabulary contains regex metacharacters (`c++`, `c#`, `node.js`, `ci/cd`).
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`(?<![a-z0-9+#])${escaped}(?![a-z0-9+#])`, 'g');

    if (pattern.test(haystack)) {
      found.push(skill);
      haystack = haystack.replace(pattern, ' ');
    }
  }

  // Restore the vocabulary's own order, which groups related skills together.
  return vocabulary.filter((skill) => found.includes(skill));
}
