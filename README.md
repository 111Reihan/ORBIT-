<div align="center">

# Orbit

### Career guidance for students: find a career that fits, then follow a plan to reach it.

**[Live app](https://infriqa-hackathon.onrender.com)** · **[Walkthrough video](#walkthrough-video)** · **[Architecture](#architecture)** · **[Run locally](#run-locally)**

Infriqa Hackathon 2026 submission

</div>

<p align="center"><img src="docs/screens/home.png" alt="Orbit home: a ring of technology logos that spin on scroll" width="860"></p>

---

## Contents

1. [Walkthrough video](#walkthrough-video)
2. [The problem](#the-problem)
3. [The solution](#the-solution)
4. [Screens](#screens)
5. [Architecture](#architecture)
6. [How this maps to Design, Build, Operate](#how-this-maps-to-design-build-operate)
7. [Operational evidence](#operational-evidence)
8. [Security and privacy](#security-and-privacy)
9. [Run locally](#run-locally)
10. [Deploy](#deploy)
11. [Tests and CI](#tests-and-ci)
12. [Hackathon provenance](#hackathon-provenance)
13. [Submission checklist](#submission-checklist)

---

## Walkthrough video

<!--
TEAM: add the video here, then delete this comment.
Option A (plays inside GitHub): edit this README on github.com, drag your .mp4 (under 100 MB) into the editor, and GitHub inserts a link that plays inline. Paste it on its own line below.
Option B (YouTube/Drive): replace the placeholder with
[![Orbit walkthrough](docs/screens/home.png)](PASTE-VIDEO-LINK-HERE)
-->

> **Video coming here.** The walkthrough covers Design → Build → Operate: the idea and architecture, a live tour of the app, and the deployment with its health checks and limits.

| Suggested chapters | Length |
|---|---|
| 1. The problem and the idea | 0:30 |
| 2. Architecture and design choices | 1:00 |
| 3. Live demo: explore, assess, plan, exam, AI study buddy | 2:00 |
| 4. Operate: deployment, health checks, limits, CI | 1:00 |

---

## The problem

Students choose careers from hearsay, then do not know which skills to learn first or in what order. Generic advice does not say why a career fits, what is missing, or what to build next. Doubts that come up while studying have no quick, patient place to go.

## The solution

Orbit turns "what should I become?" into a plan a student can follow.

| Step | What Orbit does |
|---|---|
| **Explore** | Ranks 15 careers by fit with the student's interests, work style and skills. Scores are rule-based and show their reasons, so they are a starting point and not a black box. |
| **Assess** | Skills can be rated honestly or checked with a short quiz. |
| **Plan** | Gaps for the chosen career become a roadmap of milestones and projects. |
| **Test and track** | Exams built from the student's goal and gaps, streaks and charts, and a printable portfolio. |
| **Ask** | A docked AI study buddy answers doubts. It accepts photos, PDFs, text files, pasted images and voice input. |

Everything works without an account, and guest progress stays in the browser. Signing in (email, Google, Facebook or Apple) adds sync across devices and a higher AI allowance. The AI study buddy also works for guests, with a small daily limit.

**Why it works for judges and students alike:** the career engine is deterministic and explainable, so it runs and can be tested with no AI key. Gemini is added where language understanding helps: study doubts and coaching.

## Screens

<table>
  <tr>
    <td><img src="docs/screens/careers.png" alt="Career paths ranked by fit"><br><sub><b>Explore:</b> careers ranked by fit, with filters.</sub></td>
    <td><img src="docs/screens/ai-buddy.png" alt="AI study buddy docked at one fifth of the screen"><br><sub><b>Ask:</b> the study buddy docks at one fifth of the screen (shown in demo mode, without a key).</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screens/skill-gaps.png" alt="Skills to develop for a chosen career"><br><sub><b>Plan:</b> skills to develop for the chosen career.</sub></td>
    <td><img src="docs/screens/roadmap.png" alt="Learning roadmap with milestones"><br><sub><b>Plan:</b> a roadmap of milestones and projects.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screens/exams.png" alt="Exam setup built from the student's goal"><br><sub><b>Test:</b> exams built from the goal and gaps.</sub></td>
    <td><img src="docs/screens/progress.png" alt="Progress and goals with streaks and charts"><br><sub><b>Track:</b> streaks, charts and goals.</sub></td>
  </tr>
</table>

## Architecture

```mermaid
flowchart LR
  B["Browser<br/>static HTML, CSS and JS, no framework"] -->|same-origin API| S["Node.js server"]
  B --> E["Rule-based career engine<br/>guest progress in localStorage"]
  S --> A["Auth: scrypt passwords,<br/>sessions, email verification"]
  S --> D[("SQLite<br/>encrypted profile and progress")]
  S --> L["Limits: per client,<br/>per user, daily AI budgets"]
  S -->|"key stays on the server"| G["Google Gemini API"]
  S --> M["SMTP<br/>confirmation emails"]
  S --> H["/healthz and /api/status"]
```

| Layer | Details |
|---|---|
| Frontend | Plain JavaScript modules and CSS. Strict Content Security Policy (no inline script or style). A scroll-driven opening that blends into the app, a logo ring that spins on scroll, a docked chat panel, and a responsive layout checked at 390 px. |
| Backend | `server.js` and `lib/`: auth, database, encryption, AI, mail and rate limits. No web framework, and Gemini is called with `fetch` and no SDK, so the dependency list stays short. |
| AI | `lib/ai.js` calls Gemini `generateContent` with structured output for coaching and exams. Inputs are bounded: up to 3 files, 2000 characters per turn, and capped upload sizes. Rate limit and blocked-content replies are turned into plain messages. |
| Data | Profile, progress and email are encrypted at rest with `ORBIT_DATA_KEY`. Production refuses to start without it. |

The AI study buddy is a single assistant, not a multi-agent system.

## How this maps to Design, Build, Operate

| Pillar | Where to look in this repo |
|---|---|
| **Design** | The architecture above. The explainable scoring engine and its tests (`lib/`, `test/`). The security model: CSP, encrypted storage, bounded AI inputs, key kept server-side. |
| **Build** | A working Node 22 app with 15 pages. Gemini integration with structured output and file upload. CI on every push: unit and security tests, plus browser tests in Chromium, Firefox and WebKit, including automated accessibility checks. |
| **Operate** | `GET /healthz` liveness probe and `GET /api/status` readiness flags. Rate limits for sign-in and email. Per-user and server-wide daily AI budgets. A production safety check at startup. See [Operational evidence](#operational-evidence). |

## Operational evidence

**Measured on a production-mode build in a development sandbox, not on the live host:**

| Check | Result |
|---|---|
| Server start to first healthy response | about 0.13 s |
| Home page in a real browser: DOMContentLoaded / load | 0.16 s / 0.23 s |
| Slow main-thread tasks during first load | none |
| Largest script, gzip | about 8 KB |
| `npm audit` on production dependencies | 0 vulnerabilities |
| CI on the latest commit | unit, Chromium, Firefox and WebKit all pass |

**Controls built in for running it:**

| Control | Setting |
|---|---|
| AI calls per user or guest per minute | 6 (`ORBIT_AI_USER_PER_MIN`) |
| AI calls per guest per day (by network address) | 12 (`ORBIT_AI_GUEST_DAILY`) |
| AI calls per user per day | 30 (`ORBIT_AI_USER_DAILY`) |
| AI calls for the whole server per day | 300 (`ORBIT_AI_DAILY_LIMIT`) |
| Sign-in related calls per client per minute | 30 (`ORBIT_AUTH_LIMIT`) |
| Emails per day for the whole server | 500 (`ORBIT_MAIL_DAILY`) |

**To record from the live host before submitting** (take screenshots from the Render dashboard and Google AI Studio):

| Item | Where | Result |
|---|---|---|
| Deploy status and time | Render, Events | _to add_ |
| Response time and error rate over the demo | Render, Metrics | _to add_ |
| Gemini requests used | Google AI Studio, usage | _to add_ |
| Cost | Free tier, so zero. State any paid plan used. | _to add_ |

## Security and privacy

- Passwords are hashed with scrypt, and sessions are stored hashed.
- Social sign-in uses the authorization-code flow with a one-time state value (and PKCE for Google). An account joins an existing one only when the provider vouches for the same confirmed email.
- Profile, progress and emails are encrypted at rest.
- Strict CSP, `nosniff`, no framing, and same-origin only requests.
- The Gemini key is read from the server environment and sent only in a request header. It is never sent to the browser.
- Free-tier Gemini requests may be used by Google to improve its products, so students should not share private data. The in-app Privacy page says this.

## Run locally

Requires Node.js 22.13 or newer.

```sh
npm install
npm start
```

Open `http://localhost:3000`. The app works with no secrets. For the AI study buddy, get a free key at https://aistudio.google.com/apikey and put it in a `.env` file next to `server.js`:

```
GEMINI_API_KEY=your-key
```

Git ignores `.env`. Never commit keys or put them in browser code. Accounts need working email (`SMTP_URL`) in production. In local development, confirmation links are printed to the terminal.

## Deploy

The live app runs the full Node server on Render. Free-plan limits: the site sleeps after about 15 minutes idle (the first visit then takes about 30 seconds), and the database is erased on each restart or redeploy. Use a persistent disk for real users.

Build command `npm ci`, start command `npm start`, health check path `/healthz`. Set these environment variables on the host and never commit them:

| Variable | Purpose |
|---|---|
| `NODE_ENV=production`, `NODE_VERSION=22`, `TRUST_PROXY=1` | Production mode behind the host's proxy |
| `BASE_URL` | Public address, such as `https://infriqa-hackathon.onrender.com`. Used in email links. |
| `ORBIT_DATA_KEY` | 64 hex characters that encrypt stored data. Generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Never change it after users sign up. |
| `GEMINI_API_KEY` | Free key from Google AI Studio |
| `SMTP_URL` | Needed for email sign-up in production, for example `smtps://name%40gmail.com:APP_PASSWORD@smtp.gmail.com:465` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Turns on Google sign-in. Create an OAuth client at https://console.cloud.google.com/apis/credentials and add the redirect address below. |
| `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET` | Turns on Facebook sign-in (https://developers.facebook.com/apps). |
| `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` | Turns on Apple sign-in. Needs a paid Apple Developer account (Services ID and a Sign in with Apple key). |

Register `https://YOUR-SITE/api/auth/oauth/google/callback` with Google, and the same path with `facebook` or `apple` for the others. A provider whose values are missing shows as a greyed-out button, so nothing breaks while it is not set up.

`/healthz` shows that the process is up. `/api/status` shows whether AI and email are configured. A healthy process does not prove Gemini or email are working, so test a sign-up and a chat message after each deploy.

## Tests and CI

```sh
npm test                 # unit, security, auth, social sign-in (fake provider), AI, hardening and engine tests
npm run test:e2e         # browser tests with accessibility checks
python3 tools/intro-check.py http://localhost:3000   # opening sequence; server must be running
node --env-file=.env tools/check-ai.mjs              # one real Gemini call to confirm your key works
```

GitHub Actions runs the unit tests and the browser tests in Chromium, Firefox and WebKit on every push and pull request.

## Hackathon provenance

Orbit existed before the Infriqa challenge ([original project](https://github.com/111Reihan/Orbit)). This repository is the hackathon working copy and keeps the original product and its tests.

**Work done during the event:**

- A scroll-driven opening that merges into the app, a new orbit logo, and a logo ring that spins on scroll.
- A top-right profile menu, a cleaner top bar, and one consistent dark look across all pages.
- A docked AI study buddy with file, photo, paste and voice input.
- Moving the AI from a paid provider to the free Gemini API.
- Hardened tests and CI across three browsers, accessibility fixes, and the production deployment.

The git history shows the dates of each change.

## Submission checklist

| Deliverable | Status |
|---|---|
| Problem and solution overview | Done, above |
| System architecture diagram | Done, [above](#architecture) |
| Working application | Done |
| Live deployment URL | https://infriqa-hackathon.onrender.com |
| Operational evidence | Partly done: add the live-host numbers in the table above |
| Public source code | This repository |
| Walkthrough video | To add: see [Walkthrough video](#walkthrough-video) |
