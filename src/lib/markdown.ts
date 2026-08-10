import { marked } from 'marked';
import DOMPurify from 'dompurify';

/**
 * Renders untrusted Markdown to HTML that is safe to inject with `dangerouslySetInnerHTML`.
 *
 * Markdown permits raw HTML, so `marked` alone will happily emit `<img onerror=...>` or a
 * `<script>` tag straight from resume content or a model response. Every rendered string in
 * this app passes through DOMPurify first; the allowlist below covers what Markdown can
 * legitimately produce and nothing else.
 */
const ALLOWED_TAGS = [
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'p', 'br', 'hr', 'span', 'div',
  'strong', 'em', 'b', 'i', 'del', 's', 'mark',
  'ul', 'ol', 'li',
  'blockquote', 'pre', 'code',
  'a',
  'table', 'thead', 'tbody', 'tr', 'th', 'td',
];

const ALLOWED_ATTR = ['href', 'title', 'target', 'rel', 'class', 'align'];

let hooksInstalled = false;

/** Forces every rendered link to open safely, without trusting the source Markdown. */
function installHooks() {
  if (hooksInstalled) return;
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A' && node.hasAttribute('href')) {
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener noreferrer nofollow');
    }
  });
  hooksInstalled = true;
}

/**
 * Parses Markdown and returns sanitized HTML.
 *
 * Client-only: DOMPurify needs a DOM. Call it from effects or event handlers, never during
 * a server render.
 */
export async function renderMarkdown(source: string): Promise<string> {
  if (!source) return '';
  installHooks();

  const html = await marked.parse(source, { async: true, gfm: true, breaks: true });

  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    // Block javascript:, data:, and other scheme-based payloads in href.
    ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|tel:|#|\/)/i,
  });
}
