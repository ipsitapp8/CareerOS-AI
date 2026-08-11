import { env } from '../../config/env';

/**
 * The single place this app talks to a language model.
 *
 * Every model-backed feature here (resume analysis, resume generation, bullet rewriting,
 * job-description parsing, cover letters) follows the same contract: ask the model, and if
 * anything at all goes wrong — no key configured, upstream error, malformed JSON, timeout —
 * return `null` so the caller falls back to a deterministic local implementation. That is
 * why every function below returns `T | null` rather than throwing: a missing API key is a
 * normal, supported state for this app, not an error, and the product stays fully usable
 * with no credentials at all.
 */

const API_URL = 'https://api.openai.com/v1/chat/completions';
const MODEL = 'gpt-4o-mini';
const TIMEOUT_MS = 30_000;

export interface ModelRequest {
  /** Role instruction, e.g. "You are an expert resume writer." */
  system: string;
  prompt: string;
  /** Label used in server-side logs when the call fails. Never sent upstream. */
  context: string;
  maxTokens?: number;
  /** Low by default: these are structured extraction tasks, not creative writing. */
  temperature?: number;
}

/** Whether a model is available. Callers use it to label output as AI- or rule-generated. */
export function isModelConfigured(): boolean {
  return Boolean(env.OPENAI_API_KEY);
}

async function callModel(
  request: ModelRequest,
  responseFormat?: { type: 'json_object' }
): Promise<string | null> {
  const apiKey = env.OPENAI_API_KEY;
  if (!apiKey) return null;

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: request.maxTokens ?? 2000,
        temperature: request.temperature ?? 0.4,
        ...(responseFormat ? { response_format: responseFormat } : {}),
        messages: [
          { role: 'system', content: request.system },
          { role: 'user', content: request.prompt },
        ],
      }),
      // Without a timeout a stalled upstream would hold the request open indefinitely.
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!res.ok) {
      // The status is logged but the body is not: it can echo back prompt content.
      console.error('[ai:%s] provider returned %d', request.context, res.status);
      return null;
    }

    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    return typeof content === 'string' ? content : null;
  } catch (error) {
    console.error('[ai:%s] provider call failed, falling back:', request.context, error);
    return null;
  }
}

/**
 * Asks for a JSON object. The result is deliberately typed `unknown` — models drift, and
 * every caller re-validates the shape with Zod before it reaches the database.
 */
export async function requestJson(request: ModelRequest): Promise<unknown | null> {
  const content = await callModel(request, { type: 'json_object' });
  if (content === null) return null;

  try {
    return JSON.parse(content);
  } catch (error) {
    console.error('[ai:%s] response was not valid JSON:', request.context, error);
    return null;
  }
}

/** Asks for free-form prose (cover letters, rewritten bullets). */
export async function requestText(request: ModelRequest): Promise<string | null> {
  const content = await callModel(request);
  const trimmed = content?.trim();
  return trimmed ? trimmed : null;
}

/** Bounds how much of a document is sent upstream, to cap token cost on pathological input. */
export function truncate(text: string, maxChars: number): string {
  return text.length <= maxChars ? text : `${text.slice(0, maxChars)}\n…[truncated]`;
}
