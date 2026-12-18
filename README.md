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

[![Watch the Orbit walkthrough (about 3 minutes, with voiceover)](docs/screens/video-poster.jpg)](https://github.com/111Reihan/Infriqa-hackathon/blob/main/docs/orbit-walkthrough.mp4)

**[Watch the walkthrough](https://github.com/111Reihan/Infriqa-hackathon/blob/main/docs/orbit-walkthrough.mp4)** (about 3 minutes, with voiceover). It follows a student through Orbit: profile, ranked careers with reasons, skill gaps, a personal roadmap, exams, streaks and progress, the project portfolio, and the Orbit Buddy AI chatbot. The file is in the repo at `docs/orbit-walkthrough.mp4`.

| Suggested chapters | Length |
|---|---|
| 1. The problem and the idea | 0:30 |
| 2. Architecture and design choices | 1:00 |
| 3. Live demo: explore, assess, plan, exam, track | 2:00 |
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

Orbit needs no account and no API key. Progress stays in the student's browser.

**Why it works for judges and students alike:** the career engine is deterministic and explainable, so every score shows its reasons and the whole app can be run and tested offline.

## Screens

<table>
  <tr>
    <td><img src="docs/screens/careers.png" alt="Career paths ranked by fit"><br><sub><b>Explore:</b> careers ranked by fit, with filters.</sub></td>
    <td><img src="docs/screens/skill-gaps.png" alt="Skills to develop for a chosen career"><br><sub><b>Plan:</b> skills to develop for the chosen career.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screens/roadmap.png" alt="Learning roadmap with milestones"><br><sub><b>Plan:</b> a roadmap of milestones and projects.</sub></td>
    <td><img src="docs/screens/exams.png" alt="Exam setup built from the student's goal"><br><sub><b>Test:</b> exams built from the goal and gaps.</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screens/progress.png" alt="Progress and goals with streaks and charts"><br><sub><b>Track:</b> streaks, charts and goals.</sub></td>
  </tr>
</table>

## Architecture

```mermaid
flowchart LR
  B["Browser<br/>static HTML, CSS and JS, no framework"] -->|same-origin requests| S["Node.js server<br/>static files and security headers"]
  B --> E["Rule-based career engine<br/>progress in localStorage"]
  S --> H["/healthz"]
```

| Layer | Details |
|---|---|
| Frontend | Plain JavaScript modules and CSS. Strict Content Security Policy (no inline script or style). A scroll-driven opening that blends into the app, a logo ring that spins on scroll, and a responsive layout checked at 390 px. |
| Backend | `server.js` and `lib/`: static files and security headers. No web framework, no database and no runtime dependencies. |
| Data | No accounts and no personal data on the server. Profile and progress live in the browser (`localStorage`). |

## How this maps to Design, Build, Operate

| Pillar | Where to look in this repo |
|---|---|
| **Design** | The architecture above. The explainable scoring engine and its tests (`lib/`, `test/`). The security model: CSP, no stored personal data, no secrets. |
| **Build** | A working Node 22 app with 15 pages. CI on every push: engine and security tests, plus browser tests in Chromium, Firefox and WebKit, including automated accessibility checks. |
| **Operate** | `GET /healthz` liveness probe. A production safety check at startup. See [Operational evidence](#operational-evidence). |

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

**To record from the live host before submitting** (take screenshots from the Render dashboard):

| Item | Where | Result |
|---|---|---|
| Deploy status and time | Render, Events | _to add_ |
| Response time and error rate over the demo | Render, Metrics | _to add_ |
| Cost | Free tier, so zero. State any paid plan used. | _to add_ |

## Security and privacy

- No accounts, passwords or emails are collected. Progress stays in the browser.
- Strict CSP, `nosniff`, no framing, and same-origin only requests.
- The server holds no keys and no user data.

## Run locally

Requires Node.js 22.13 or newer.

```sh
npm install
npm start
```

Open `http://localhost:3000`. The app needs no secrets and no API key.

## Deploy

The live app runs the full Node server on Render. Free-plan limit: the site sleeps after about 15 minutes idle, so the first visit then takes about 30 seconds.

Build command `npm ci`, start command `npm start`, health check path `/healthz`. Set these environment variables on the host and never commit them:

| Variable | Purpose |
|---|---|
| `NODE_ENV=production`, `NODE_VERSION=22`, `TRUST_PROXY=1` | Production mode behind the host's proxy |
| `BASE_URL` | Public address, such as `https://infriqa-hackathon.onrender.com`. Must be https in production. |

`/healthz` shows that the process is up.

## Tests and CI

```sh
npm test                 # engine, security and hardening tests
npm run test:e2e         # browser tests with accessibility checks
python3 tools/intro-check.py http://localhost:3000   # opening sequence; server must be running
```

GitHub Actions runs the unit tests and the browser tests in Chromium, Firefox and WebKit on every push and pull request.

## Hackathon provenance

Orbit existed before the Infriqa challenge ([original project](https://github.com/111Reihan/Orbit)). This repository is the hackathon working copy and keeps the original product and its tests.

**Work done during the event:**

- A scroll-driven opening that merges into the app, a new orbit logo, and a logo ring that spins on scroll.
- A top-right profile menu, a cleaner top bar, and one consistent dark look across all pages.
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
| Walkthrough video | [Watch it](#walkthrough-video), also at `docs/orbit-walkthrough.mp4` |
