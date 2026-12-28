<div align="center">
  <img src="src/app/icon.svg" alt="Whistr logo" width="72" height="72" />

  # Whistr

  **Honest feedback, anonymously.**

  Share a link, collect anonymous messages from anyone — no names attached, just real thoughts delivered to you.

  **[▶ Watch the walkthrough (3:30)](https://drive.google.com/file/d/1hwL6jbzgx7dZhxZ4Yi9L9t390NmdmMVh/view?usp=sharing)**

  <sub>Built with Next.js · TypeScript · Tailwind · MongoDB · NextAuth</sub>
</div>

---

## Overview

Whistr gives every user a personal public link. Anyone can visit it and send an
anonymous message — no account required. Recipients read, manage, and delete
their messages from a private dashboard, and can pause their inbox at any time.
Signed-in senders who need a nudge can generate AI-suggested prompts to break
the ice.

It also runs **private surveys** for classes and teams: each invited person
answers once, and the app stores nothing that links an answer to a person.

## The problem

A class or team survey needs two things that pull against each other:

- **One answer per person**, so nobody can vote twice. That needs a sign-in.
- **Honest answers**, which people only give when nobody can trace them. That
  needs no sign-in.

Many tools solve this with a promise: they know who wrote what, and say they
will not look. Whistr uses **RSA blind signatures** instead. The server checks
who you are and signs a hidden token. Later your browser sends the answers with
that token and no login. The server can check its own signature, but cannot
recognise which person the token was signed for.

### Inbox or survey?

| | Inbox (`/u/username`) | Survey (`/s/id`) |
| --- | --- | --- |
| Who can write | Anyone with the link | Only invited emails, signed in |
| How often | Many times (rate limited) | Once |
| Stored about the sender | A salted hash of the IP, and the time | That they started, but not what they answered or when |
| Privacy | Pseudonymous | Not linked to a person by anything the app stores |

## Screenshots

All names and answers are made up. The summary shown is the built-in sample, not
real AI output.

| Create a survey | Results |
| --- | --- |
| ![The survey editor](docs/screenshots/create.jpg) | ![Results with a summary and rating bars](docs/screenshots/results.jpg) |

| What is and is not private | Answering on a phone |
| --- | --- |
| <img src="docs/screenshots/before-you-start.jpg" alt="Privacy explanation shown before the survey" width="300" /> | <img src="docs/screenshots/answer.jpg" alt="Answer form on a phone" width="300" /> |

## Architecture

```mermaid
flowchart LR
  B["Browser<br/>creates, hides and keeps the token"]
  subgraph App["Next.js on Vercel"]
    S["Sign route<br/>knows the person,<br/>sees a hidden token"]
    R["Response route<br/>sees the answers,<br/>refuses cookies"]
    O["Results, CSV and summary routes<br/>one shared lock"]
  end
  DB[("MongoDB<br/>users, messages,<br/>surveys, responses")]
  U[("Upstash Redis<br/>rate limits")]
  AI["OpenAI<br/>groups text answers"]
  B -- "with login" --> S
  B -- "without login" --> R
  B -- "survey owner" --> O
  S --> DB
  R --> DB
  O --> DB
  S -.-> U
  R -.-> U
  O -- "text with known personal details removed" --> AI
```

## Privacy flow

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as Server
  participant D as Database
  B->>B: 1. Make a random token and blind (hide) it
  B->>S: 2. Send the hidden token, signed in
  S->>D: Is this person invited and not yet issued? Mark them, in one step
  S-->>B: 3. Signature on the hidden token
  B->>B: 4. Unblind: now a valid signature on the real token
  Note over B: Send now, or wait and send later
  B->>S: 5. Send token, signature and answers, with no cookies
  S->>S: Check the signature
  S->>D: Save the answers. The id is the hash of the token, so it works once
```

The server sees the person in step 2 and the answers in step 5. The token looks
different in each, and only the browser knows how the two are connected.

- The cryptography is [`@cloudflare/blindrsa-ts`](https://github.com/cloudflare/blindrsa-ts),
  following [RFC 9474](https://www.rfc-editor.org/rfc/rfc9474). None of it is
  home-made.
- Each survey has its own 2048-bit key. The private half is encrypted with
  AES-256-GCM before it is stored.
- A saved response has three fields: a random-looking id, the survey and the
  answers. No user, email, IP, user agent or time.
- Results open only when the survey has been closed for a minute **and** has at
  least 5 responses. Until then the owner is not even told the count.
- Each question's answers are shuffled separately.

## Threat model

| Someone tries to | What stops them | Checked in |
| --- | --- | --- |
| Answer twice | One signature per person, and one use per token, both decided by single database steps | `responses.test.ts` |
| Invent a token | It needs a valid signature from that survey's key | `responses.test.ts` |
| Read results early or as a non-owner | One lock shared by the page, the CSV and the summary | `results.test.ts` |
| Link answers using a copy of the database | The database holds no link: only a hash of the *hidden* token next to the email | `responses.test.ts` |
| Steal signing keys from a copy of the database | Keys are encrypted with a secret kept outside the database | `responses.test.ts` |
| Trick the AI from inside an answer | Output must match a schema, and our code counts the people, not the AI | `summary.test.ts` |
| Run a formula through the CSV | Cells that look like formulas are made harmless | `csv.test.ts` |

These tests are in `tests/integration/` and `src/lib/__tests__/`.

## Honest limits

This is a student project. No security expert has audited it, and it does **not**
protect against:

- **Whoever runs the server.** They could change the code, or compare the
  hosting provider's logs, which can include IP addresses and times. Sending
  later makes matching harder, not impossible.
- **The order of records.** The database may reveal roughly which responses came
  first to someone with direct access to it.
- **What you write.** Your style or details can identify you.
- **A dishonest owner.** They could invite accounts they control, so that only
  one of the 5 responses is from a real person.
- **Everyone giving the same answer.** Then the owner knows what each person said.
- **Names the filter does not know.** Before text goes to OpenAI, the app removes
  emails, links, long numbers, titled names, and names found in the invited
  emails. Other names stay in.
- **Losing your token.** It lives in one browser. If you clear it before sending,
  you cannot get another.

## Features

- 🔗 **Personal share link** — `/u/your-username` for collecting anonymous messages
- 🕵️ **No account needed to send** — the recipient never sees who sent a message. Inbox messages do store a salted hash of the sender's IP (for blocking), so this is pseudonymous, not fully anonymous
- 🗳️ **Private surveys** — 1 to 5 rating or text questions, up to 200 invited emails, one answer each
- 🔏 **Blind signatures** — the app stores nothing that links a survey answer to a person
- 🔒 **Locked results** — open only after closing, with at least 5 responses; CSV export included
- 🧠 **AI themes** — known personal details removed first; themes from fewer than 3 people are hidden
- 🔐 **Sign-in** — email/username + password, plus optional Google and GitHub, via NextAuth (JWT sessions)
- ✉️ **Email verification & password reset** — 6-digit codes delivered with Resend + React Email
- ⚙️ **Account settings** — change username (live session refresh), change password, delete account
- 💬 **Custom prompt** — a personalized, SSR headline on your public page (e.g. "Ask me anything about my talk")
- 📱 **QR code & sharing** — a downloadable QR for your link plus native Web Share on the dashboard
- 🛡️ **Abuse protection** — rate limiting, a verify-code attempt cap, a content filter, and block-a-sender (matched by a salted IP hash)
- 🎛️ **Inbox controls** — toggle message acceptance on/off from the dashboard
- 📥 **Paginated inbox** — messages live in their own indexed collection with "load more"
- 🔎 **Search & sort** — filter your inbox by content and order newest/oldest first
- 🟦 **Read state** — unread badge + "mark all read"
- 🗒️ **Private notes** — annotate any message; only you can see the note
- 📊 **Overview** — message stats (total, last 7 days, today) with a 14-day trend chart
- ⬇️ **Export** — download your inbox as CSV (or JSON)
- 📧 **Email digest** — optional periodic email summarizing new messages (opt-out in settings)
- ✨ **AI prompt suggestions** — streamed message ideas for signed-in senders (rate limited per user)
- 🌗 **Light & dark themes** — an editorial, minimal-mono design system with a flicker-free theme toggle
- ✅ **Type-safe & validated** — TypeScript throughout, with Zod schemas on forms and on request bodies used in database queries

## Tech stack

| Area | Choice |
| --- | --- |
| Framework | [Next.js 15](https://nextjs.org/) (App Router, Turbopack) |
| Language | TypeScript |
| Styling | Tailwind CSS + [shadcn/ui](https://ui.shadcn.com/) (Radix primitives) |
| Auth | [NextAuth](https://next-auth.js.org/) (password, Google, GitHub; JWT) |
| Blind signatures | [`@cloudflare/blindrsa-ts`](https://github.com/cloudflare/blindrsa-ts) (RFC 9474) |
| Database | MongoDB + [Mongoose](https://mongoosejs.com/) |
| Email | [Resend](https://resend.com/) + [React Email](https://react.email/) |
| AI | [OpenAI SDK](https://github.com/openai/openai-node) on the server; [Vercel AI SDK](https://sdk.vercel.ai/) (`useCompletion`) for streaming in the browser |
| Rate limiting | [@upstash/ratelimit](https://github.com/upstash/ratelimit) (in-memory fallback) |
| Validation | [Zod](https://zod.dev/) + React Hook Form |

## Getting started

### Prerequisites

- **Node.js** 24+ (required by the blind signature library)
- A **MongoDB** connection string (local `mongod`, Docker, or MongoDB Atlas)
- A **Resend** API key (for verification emails)
- An **OpenAI** API key (for message suggestions and survey summaries)

### 1. Install

```bash
git clone https://github.com/kenzo0p/Anonymous-feedback.git
cd Anonymous-feedback
npm ci
```

### 2. Configure environment

Create a `.env` file in the project root:

```bash
# Database
MONGODB_URI=mongodb://127.0.0.1:27017/whistr

# NextAuth
NEXTAUTH_SECRET=replace-with-a-long-random-string
NEXTAUTH_URL=http://localhost:3000

# Secret mixed into stored sender-IP hashes. Falls back to NEXTAUTH_SECRET;
# in production the server refuses to start if both are missing.
# Changing it later makes existing sender blocks stop matching.
IP_HASH_SALT=replace-with-another-long-random-string

# Encrypts each survey's private signing key. Must be 32 random bytes in base64
# (openssl rand -base64 32). Production refuses to start without it. If you
# lose or change it, open surveys can no longer accept new participants.
SURVEY_KEY_SECRET=

# Email (Resend)
RESEND_API_KEY=your-resend-api-key
# The sender. Must be on a domain you verified in Resend. Without it, Resend's
# test address is used, which only delivers to your own Resend account.
# EMAIL_FROM="Whistr <hello@your-domain.com>"

# AI suggestions and survey summaries (OpenAI)
OPENAI_API_KEY=your-openai-api-key
# Optional: "mock" makes sample survey summaries without calling OpenAI.
# Local work and tests only.
# AI_PROVIDER=mock

# Optional: distributed rate limiting (Upstash Redis).
# If unset, an in-memory limiter is used — fine for local dev / a single
# instance, but configure Upstash for serverless / multi-instance production.
# UPSTASH_REDIS_REST_URL=
# UPSTASH_REDIS_REST_TOKEN=

# Optional: sign in with Google and GitHub. Each button needs both values.
# GOOGLE_CLIENT_ID=
# GOOGLE_CLIENT_SECRET=
# GITHUB_CLIENT_ID=
# GITHUB_CLIENT_SECRET=

# Optional: protects the weekly digest job. Without it the job always refuses.
# CRON_SECRET=

# Optional: extra words for the content filter, separated by commas.
# BLOCKED_WORDS=
```

> Generate a strong secret with `openssl rand -base64 32`.

### 3. Run the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Spin up a local MongoDB (optional)

```bash
docker run -d --name whistr-mongo -p 27017:27017 mongo:7
```

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the dev server (Turbopack) |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Type-check with `tsc` |
| `npm test` | Run the Vitest suite |
| `npm run test:watch` | Vitest in watch mode |

Dev/ops helpers in `scripts/`:

- `node --env-file=.env scripts/seed-test-user.mjs` — seed a verified user with sample messages (dev only)
- `node --env-file=.env scripts/migrate-messages.mjs` — backfill embedded `users.messages[]` into the standalone `messages` collection (`PRUNE=1` to remove the old arrays afterward)

## Project structure

```
src/
├── app/
│   ├── (app)/dashboard/      # Authenticated dashboard (paginated inbox)
│   ├── (app)/surveys/        # Create, manage and read surveys
│   ├── s/[id]/               # Answer a survey (invited people)
│   ├── (auth)/               # sign-in, sign-up, verify
│   ├── api/                  # Route handlers (see below)
│   ├── u/[username]/         # Public message page
│   ├── context/              # AuthProvider (SessionProvider)
│   ├── icon.svg              # App favicon (the Whistr mark)
│   ├── layout.tsx            # Root layout + theme init
│   └── page.tsx              # Landing page
├── components/               # Logo, Navbar, MessageCard, ThemeToggle, ui/
├── helpers/                  # sendVerificationEmail
├── lib/                      # dbConnect, resend, ratelimit, utils
│   ├── blindToken.ts         # Blind signatures: the browser's half
│   ├── surveyKeys.ts         # Blind signatures: the server's half
│   ├── surveyResults.ts      # The one lock on results
│   └── surveySummary.ts      # AI themes
├── model/                    # Mongoose User, Message, Survey, SurveyResponse
├── schemas/                  # Zod schemas
├── types/                    # ApiResponse, next-auth augmentation
└── middleware.ts             # Route protection
emails/                       # React Email templates
scripts/                      # Seed + migration helpers
```

## API routes

| Method | Route | Purpose |
| --- | --- | --- |
| `POST` | `/api/sign-up` | Register a user and send a verification code |
| `POST` | `/api/verify-code` | Verify an account with its code |
| `POST` | `/api/forgot-password` | Email a password-reset code (no account enumeration) |
| `POST` | `/api/reset-password` | Reset the password with an emailed code |
| `GET`  | `/api/check-username-unique` | Live username-availability check |
| `POST` | `/api/send-message` | Send an anonymous message (public; content-filtered) |
| `POST` | `/api/block-sender` | Block a sender and purge their messages |
| `GET`  | `/api/get-messages` | Fetch the signed-in user's messages (`?page`, `?limit`, `?q`, `?sort`) |
| `POST` | `/api/message-note` | Save a private note on a message (owner-scoped) |
| `POST` | `/api/mark-read` | Mark all messages read |
| `GET`  | `/api/stats` | Inbox stats + 14-day daily series |
| `GET`  | `/api/export` | Download messages (`?format=csv\|json`) |
| `GET` / `POST` | `/api/update-digest` | Read / toggle the email-digest preference |
| `GET`  | `/api/cron/send-digests` | Cron: email digests (Bearer `CRON_SECRET`) |
| `DELETE` | `/api/delete-message/[messageid]` | Delete a message (owner-scoped) |
| `GET` / `POST` | `/api/accept-messages` | Read / toggle inbox acceptance |
| `POST` | `/api/change-password` | Change password (requires current password) |
| `POST` | `/api/update-username` | Change username (uniqueness-checked) |
| `GET` / `POST` | `/api/update-prompt` | Read / set the public-page prompt |
| `DELETE` | `/api/delete-account` | Delete account + all messages (password-confirmed) |
| `POST` | `/api/suggest-messages` | Stream AI-generated message prompts (signed-in, rate limited) |
| `*` | `/api/auth/[...nextauth]` | NextAuth handlers |

### Surveys

| Method | Route | Who | Purpose |
| --- | --- | --- | --- |
| `GET` / `POST` | `/api/surveys` | Owner | List / create surveys |
| `GET` / `PATCH` / `DELETE` | `/api/surveys/[id]` | Owner | Read / edit / delete (edit and delete: drafts only) |
| `POST` | `/api/surveys/[id]/open` | Owner | Open the survey and create its keys |
| `POST` | `/api/surveys/[id]/close` | Owner | Close early (cannot be undone) |
| `GET` | `/api/surveys/[id]/participate` | Invited | Read the questions |
| `GET` | `/api/surveys/[id]/key` | Anyone | The survey's public key |
| `POST` | `/api/surveys/[id]/sign` | Invited | Sign one hidden token |
| `POST` | `/api/surveys/[id]/responses` | Token holder | Save answers; refuses cookies |
| `GET` | `/api/surveys/[id]/results` | Owner | Results, once unlocked |
| `GET` | `/api/surveys/[id]/results/export` | Owner | Results as CSV |
| `POST` | `/api/surveys/[id]/summary` | Owner | Create the AI summary, once |

## Testing & CI

Unit tests (Zod schemas, the rate limiter, moderation, utilities) run anywhere
with `npm test`. Integration tests — model behavior and the actual API route
handlers (moderation, verify-code cap, ownership scoping, pagination, password
reset, operator injection, blind signatures, results, summaries) — activate automatically when `MONGODB_URI` is set, and skip otherwise
(in CI a missing database is an error, so they can never be skipped silently).
They refuse any database that is not on localhost with "test" in its name.
Every push and pull request runs [CI](.github/workflows/ci.yml) — lint, type
check, tests (against a MongoDB service), and a production build.

## Security

- **Rate limiting** (`src/lib/ratelimit.ts`) guards the sensitive routes: sign-in
  (per account), sign-up, anonymous message sends, verification-code
  submissions, and username checks. It uses Upstash Redis when configured and a
  built-in in-memory limiter otherwise.
- **Verify-code hardening** — verification codes are capped at 5 attempts. After
  the cap is hit the code is invalidated (so the remaining 6-digit space can't
  be brute-forced) and the user must request a new one.
- **Owner-scoped deletes** — message deletion is scoped to the authenticated
  recipient, so users can only delete their own messages.
- **Moderation** — incoming messages pass a content blocklist
  (`src/lib/moderation.ts`, extendable via `BLOCKED_WORDS`). Recipients can
  block a sender by a salted IP hash (`src/lib/hashIp.ts`) — future messages are
  silently dropped and the sender's existing messages are purged. Message
  records never contain the raw IP, but the hash is not anonymous: anyone with
  the secret salt could hash every IPv4 address and find a match. The rate
  limiter also holds raw IPs in its keys (Redis or memory) for its short window.
- **Input validation** — request bodies used in queries pass a Zod schema first
  (`src/lib/parseBody.ts`), so operator objects like `{"$ne": null}` get a 400.

## Design

Whistr uses a **minimal-mono** system: ink-on-paper surfaces, hairline borders,
Geist typography, and a single restrained cobalt accent used sparingly. The
logo mark is a focal dot with two arcs rippling outward — a whisper travelling
as sound. Full light and dark themes ship out of the box, with the theme set
before first paint to avoid a flash.

## Deployment

Step-by-step instructions for Vercel, MongoDB Atlas, Upstash, Resend and the
Google/GitHub sign-ins are in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## License

Released under the MIT License.
