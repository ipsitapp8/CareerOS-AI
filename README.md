# CareerOS AI

A job-search workspace that replaces the spreadsheet: a drag-and-drop application pipeline,
a Markdown resume studio with ATS-style scoring, interview scheduling, document storage, and
funnel analytics — behind a single authenticated account.

Built with Next.js 16 (App Router), React 19, TypeScript, PostgreSQL, and Drizzle ORM.

```
┌──────────────┬───────────────┬──────────────┬──────────────┐
│  WISHLIST 4  │   APPLIED 11  │ INTERVIEW 3  │    OFFER 1   │
├──────────────┼───────────────┼──────────────┼──────────────┤
│ Stripe       │ Vercel        │ Linear       │ Figma        │
│ Backend Eng  │ Frontend Eng  │ Product Eng  │ Senior SWE   │
│ ★ 82 match   │ ★ 74 match    │ ★ 91 match   │ ★ 88 match   │
└──────────────┴───────────────┴──────────────┴──────────────┘
```

---

## Contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [API reference](#api-reference)
- [Data model](#data-model)
- [Testing](#testing)
- [Security](#security)
- [Design decisions](#design-decisions)
- [Deployment](#deployment)

---

## Features

| Area | What it does |
| --- | --- |
| **Pipeline tracker** | Kanban board with HTML5 drag-and-drop across five stages, plus a sortable list view. Stage changes apply optimistically and roll back if the server rejects them. |
| **Resume studio** | Split-pane Markdown editor with live preview, draft duplication, and one active resume per account. |
| **ATS analysis** | Scores a resume against a specific job posting and returns missing keywords plus tailoring advice. Uses a model when configured, and a deterministic heuristic analyser otherwise. |
| **Mock interview** | A timed behavioural round. Answer by typing or out loud via speech-to-text, with a live countdown and STAR indicators that light up as you speak. Every answer is scored on structure, quantified impact, ownership language, filler density, and pacing, then replayed in a session report. |
| **Career coach** | Conversational assistant with persistent history, optionally scoped to one application for context. |
| **Interviews & calendar** | Schedule rounds against an application, track interviewers and status, and view everything on a month calendar alongside target dates. |
| **Company workspace** | Per-company page with contacts, autosaving notes, and every application at that company. |
| **Documents** | Upload and download resumes, offer letters, and transcripts with type and size validation. |
| **Analytics** | Totals, stage breakdown, an eight-week application trend, and funnel conversion rates measured against *submitted* applications rather than wishlist entries. |
| **Sample workspace** | One click loads seven companies, ten applications across every stage, scheduled interviews, a scored resume, and a completed mock interview — so the app is never a blank board on first open. |

---

## Tech stack

| Layer | Choice | Why |
| --- | --- | --- |
| Framework | Next.js 16, App Router | Route handlers and pages in one deployable; server components where they help. |
| UI | React 19, CSS Modules | No runtime CSS-in-JS cost; styles are scoped without a utility-class build step. |
| Language | TypeScript (strict) | `npm run typecheck` gates every change. |
| Database | PostgreSQL | Relational data with real foreign keys and cascade rules. |
| ORM | Drizzle | SQL-shaped, fully typed, with generated migrations checked into the repo. |
| Validation | Zod 4 | One schema per input, shared between service layer and route handlers. |
| Auth | NextAuth (credentials, JWT sessions) | bcrypt hashing at cost 12, no third-party identity provider required. |
| Testing | Vitest | Fast, native ESM and TypeScript, no separate transform config. |

---

## Architecture

```
   Browser
      │  fetch('/api/v1/…')
      ▼
┌─────────────────────────────────────────────────────────────┐
│  Route handlers      src/app/api/v1/**/route.ts             │
│  ── authenticate ─ rate-limit ─ validate ─ map errors ──────│
└─────────────────────────────────────────────────────────────┘
      │  (userId, validated input)
      ▼
┌─────────────────────────────────────────────────────────────┐
│  Services            src/services/tracker/*.ts              │
│  ── business logic, every query scoped by userId ───────────│
└─────────────────────────────────────────────────────────────┘
      │  Drizzle
      ▼
┌─────────────────────────────────────────────────────────────┐
│  PostgreSQL          src/db/schema.ts + migrations/         │
└─────────────────────────────────────────────────────────────┘
```

Each layer has one job:

- **Route handlers** never contain business logic. They resolve the session, apply rate
  limits, parse the body with a Zod schema, call one service function, and translate
  outcomes into HTTP. Failures funnel through `handleRouteError`, which passes typed
  `AppError`s through and reduces everything else to an opaque 500 so internal details
  (SQL text, file paths, stack traces) never reach a client.
- **Services** own the data access. Every query filters on `userId`, so authorisation is
  enforced in the `WHERE` clause rather than by a separate check that could be forgotten.
  Ownership failures raise `AppError('NOT_FOUND', …)` — the same response an absent record
  produces — so the API cannot be used to probe for other users' record IDs.
- **The database** enforces what it can: unique constraints on `(user_id, company_name)`,
  cascade deletes from users down, and `ON DELETE RESTRICT` on companies that still have
  applications.

### Directory layout

```
src/
├── app/
│   ├── api/v1/…            Route handlers, one per resource
│   ├── dashboard/…         Authenticated pages
│   ├── login/  signup/     Auth pages
│   └── layout.tsx          Root layout, metadata, pre-paint theme script
├── components/
│   ├── layout/             Shell and sidebar
│   ├── tracker/            Feature components (board, editor, calendar, …)
│   └── ui/                 Button, Input, EmptyState, ErrorBanner
├── config/env.ts           Environment validation, fails fast in production
├── db/                     Drizzle schema and connection pool
├── hooks/                  useApiResource, useTheme
├── lib/                    auth, errors, markdown, rateLimit, theme
├── services/               Business logic and data access
└── types/                  Shared types and NextAuth augmentations
```

---

## Getting started

**Prerequisites:** Node.js 20.9+, PostgreSQL 14+.

```bash
git clone <repo-url>
cd career-os-ai
npm install

cp .env.example .env         # then fill in DATABASE_URL and NEXTAUTH_SECRET
createdb career_os_ai        # or point DATABASE_URL at an existing database
npm run db:migrate

npm run dev                  # http://localhost:3000
```

Create an account at `/signup` — the credentials provider issues a session immediately, so
there is no email verification step to work around locally.

`OPENAI_API_KEY` is optional. Without it the resume analyser and career coach fall back to
the built-in deterministic implementations, and every feature stays usable.

### Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` | Vitest, single run |
| `npm run test:watch` | Vitest, watch mode |
| `npm run test:coverage` | Coverage report |
| `npm run verify` | Typecheck + lint + test — what CI runs |
| `npm run db:generate` | Generate a migration from schema changes |
| `npm run db:migrate` | Apply pending migrations |
| `npm run db:studio` | Drizzle Studio |

---

## API reference

All endpoints live under `/api/v1`, require an authenticated session, and are scoped to the
signed-in user. Errors share one envelope:

```json
{ "error": { "code": "VALIDATION_FAILED", "message": "Job title is required" } }
```

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/auth/signup` | Create an account. Rate limited to 5 per 15 min per IP. |
| `GET` `POST` | `/applications` | List / create applications |
| `GET` `PUT` `DELETE` | `/applications/{id}` | Read / update / delete an application |
| `PUT` | `/applications/reorder` | Persist board ordering |
| `GET` `POST` | `/companies` | List / create companies |
| `GET` `PUT` `DELETE` | `/companies/{id}` | Company workspace detail |
| `GET` `POST` | `/companies/{id}/contacts` | Contacts at a company |
| `PUT` `DELETE` | `/companies/{id}/contacts/{contactId}` | Update / delete a contact |
| `GET` `POST` | `/resumes` | List / create resume drafts |
| `GET` `PUT` `DELETE` | `/resumes/{id}` | Read / update / delete a draft |
| `POST` | `/resumes/{id}/duplicate` | Copy a draft |
| `GET` `POST` | `/analyses` | Analysis history / run an analysis. 5 per min. |
| `GET` `POST` `DELETE` | `/coach/chat` | Coach history / send / clear. 5 per min. |
| `GET` `POST` | `/interviews` | List / schedule interview rounds |
| `GET` `PUT` `DELETE` | `/interviews/{id}` | Read / update / delete a round |
| `GET` `POST` | `/prep/sessions` | Mock interview history / start a session |
| `GET` `POST` `DELETE` | `/prep/sessions/{id}` | Fetch / complete / delete a session |
| `POST` | `/prep/sessions/{id}/answers` | Submit and score one answer |
| `POST` `DELETE` | `/demo` | Load / clear the sample workspace. 3 per min. |
| `GET` `POST` | `/documents` | List / upload documents (multipart) |
| `GET` `DELETE` | `/documents/{id}` | Download / delete a document |
| `GET` | `/calendar?month&year` | Interviews and target dates for a month |
| `GET` | `/analytics` | Funnel metrics and trends |
| `GET` | `/api/health` | Liveness and database reachability |

**Status codes:** `400` validation, `401` unauthenticated, `404` not found or not yours,
`409` conflict, `413` payload too large, `415` unsupported media type, `429` rate limited
(with `Retry-After`), `500` unexpected.

---

## Data model

```
users ─┬─ profiles (1:1)
       ├─ companies ─┬─ applications ─┬─ interviews
       │             │                ├─ ai_analyses ─── resumes
       │             │                └─ mock_sessions ─── mock_answers
       │             └─ contacts
       ├─ resumes
       ├─ chat_messages
       └─ documents
```

Every user-owned table carries `user_id` with `ON DELETE CASCADE`, so deleting an account
removes all of its data in one statement. `applications.company_id` uses `ON DELETE RESTRICT`
so a company cannot be deleted out from under live applications. `(user_id, name)` on
companies is unique, which prevents duplicates without a read-then-write race.

---

## Testing

```bash
npm test
```

138 unit tests over the logic worth pinning down:

| Suite | Covers |
| --- | --- |
| `services/prep/scoring.test.ts` | STAR detection across natural phrasings, score bounds and determinism, filler and quantified-claim counting, every feedback trigger |
| `services/prep/questions.test.ts` | Seeded selection is reproducible, never repeats within a session, respects difficulty pools |
| `lib/rateLimit.test.ts` | Sliding-window accounting, per-key isolation, `Retry-After`, LRU eviction under `maxKeys` |
| `lib/errors.test.ts` | Code-to-status mapping, SQLSTATE detection through Drizzle's wrapped errors, and that `handleRouteError` never leaks internal messages |
| `config/env.test.ts` | Production fails fast on a weak or missing secret; development fills in defaults |
| `services/tracker/ai.test.ts` | Heuristic scoring bounds and determinism; hardening of untrusted model output |
| `services/tracker/analytics.test.ts` | Conversion rates, including the empty-pipeline divide-by-zero case |
| `services/tracker/document.test.ts` | Path-traversal and header-injection resistance in file names |

Route handlers and React components are deliberately out of scope for unit tests — they are
thin, and testing them meaningfully needs a database and a browser rather than mocks that
would mostly assert the mocks.

Several of these were written against behaviour that turned out to be wrong and caught it:
`z.url()` in Zod 4 accepted `localhost:3000` as a valid `NEXTAUTH_URL`; the environment
recovery path re-threw on an unrecognised `NODE_ENV` instead of falling back; and the STAR
detector missed the most common way people actually open an answer ("At Northwind our
checkout page was…") because its cues only matched explicit time markers. All fixed.

A separate class of bug only surfaced by running the app: duplicate signup returned 500
instead of 409, because Drizzle wraps driver errors and the SQLSTATE sits on `cause`. The
unit test had asserted a bare `{ code }` shape that Drizzle never actually throws.

---

## Security

| Concern | Mitigation |
| --- | --- |
| Password storage | bcrypt, cost 12 |
| Account enumeration | Sign-in runs a decoy bcrypt comparison for unknown emails, so "no such user" and "wrong password" take the same time |
| Session forgery | `NEXTAUTH_SECRET` must be ≥32 characters; production refuses to boot with a placeholder |
| Broken object-level authorisation | Every query filters on `userId`; a record belonging to someone else returns 404, not 403 |
| Stored XSS | Markdown from resumes and model responses is rendered through `marked` then sanitised with DOMPurify against a tag allowlist; links are forced to `rel="noopener noreferrer nofollow"` |
| Response-header injection | Uploaded file names are stripped of control characters and quotes, and served via RFC 6266 `filename*` |
| Path traversal | Stored paths resolve through `basename()` into the uploads directory; the stored name is a server-generated UUID |
| MIME confusion | Content type is derived from a server-side extension allowlist, never from the client's `file.type`, and served with `X-Content-Type-Options: nosniff` |
| Abuse of expensive endpoints | Sliding-window rate limits on analysis, coach, and signup |
| Signup race | The unique constraint is the source of truth; a `23505` becomes a 409 |
| Clickjacking / MIME sniffing / referrer leakage | CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS |
| Information disclosure | Unexpected errors are logged server-side and returned as an opaque 500 |

**Known limits.** Rate limiting is in-process, so it is per-instance — a multi-instance
deployment needs Redis or an edge limiter behind the same interface. Uploads go to the local
filesystem, which does not survive an ephemeral container; object storage is the production
answer. The CSP still allows `'unsafe-inline'` for scripts because Next injects inline
bootstrap code; tightening it further requires nonce-based CSP via middleware.

---

## Design decisions

**Authorisation in the `WHERE` clause, not in a guard.** Every service query includes
`eq(table.userId, userId)`. A forgotten authorisation check is the most common way this class
of app leaks data; making ownership part of the query means there is no separate check to
forget. A record you don't own is indistinguishable from one that doesn't exist.

**Errors are typed, not string-matched.** The upload endpoint previously chose its status
code by searching the error message for the substring `"limit"`. `AppError` carries an
explicit code, which maps to a status in exactly one place.

**One data-fetching hook instead of ten copies.** Each dashboard view had its own
fetch-into-state effect, none of which cancelled on unmount and any of which could commit a
stale response over a newer one. `useApiResource` centralises it: requests abort on unmount
and on URL change, superseded responses are discarded, and `loading` is *derived* from
whether the settled result matches the requested URL rather than stored — which is also why
switching URLs can't strand a spinner.

**The interview scorer is a rubric, not a model call.** It would have been easier to forward
each answer to a model and print whatever came back. A transparent rubric was chosen instead
for three reasons: it runs with no API key, the same answer always scores the same (so
practising against it is meaningful), and every point awarded or withheld can be explained
back to the candidate. It also has to be cheap — the live UI re-runs it on each keystroke to
drive the STAR indicators. The trade-off is honest and stated in the product: it assesses
*structure*, not whether your distributed-systems answer was correct. That is also why the
question bank is behavioural only — a deterministic scorer has no business grading technical
accuracy, and pretending otherwise would make the number meaningless.

**The AI features degrade instead of failing.** No API key, a provider outage, a 30-second
timeout, or a malformed response all fall back to the deterministic heuristic analyser. Model
output is treated as untrusted input: scores are clamped and rounded, keywords are truncated
to the column width and capped in count, and non-string entries are dropped.

**Funnel rates exclude the wishlist.** Wishlist entries were never submitted anywhere, so
counting them in the denominator would make anyone with a long prospect list look like they
were failing. Rates are measured against applications that actually went out.

---

## Deployment

Any platform that runs a Node.js server works — Vercel, Fly.io, Railway, or a container.

1. Provision PostgreSQL and set `DATABASE_URL`.
2. Set `NEXTAUTH_SECRET` (`openssl rand -base64 32`) and `NEXTAUTH_URL` to the public origin.
3. Run `npm run db:migrate` against the production database.
4. `npm run build && npm start`.

The app validates its environment at boot and **refuses to start in production** with a
missing or weak secret. That is deliberate: a silent fallback to a known default would mean
anyone could forge a session cookie.

Before deploying beyond a single instance, replace local-filesystem uploads with object
storage and back the rate limiter with Redis.

---

## License

MIT
