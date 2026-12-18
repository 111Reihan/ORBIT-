<div align="center">

# Orbit

### Career guidance for students: find a career that fits, then follow a plan to reach it.

**[Live app](https://infriqa-hackathon.onrender.com)** · **[Demo video](https://youtu.be/Np4eBc1jAZ4)** · **[Architecture](#architecture)** · **[Run locally](#run-locally)**

Infriqa Hackathon 2026 submission

</div>

**In one line:** Orbit is for students who do not know what to study or become. Answer a few questions and it ranks 15 careers by fit, explains each score, finds your skill gaps and builds a roadmap. No sign-up, no data leaves your browser.

**Try it in 2 minutes** at the [live app](https://infriqa-hackathon.onrender.com) (the free host can take about 30 seconds to wake up):

1. Scroll or press Space to enter, then pick interests and work style in onboarding.
2. Open **Careers** and read why the top match scored as it did.
3. Pick a career, then open **Skill gaps** and **Roadmap** for your plan.
4. Take an **Exam** built from your gaps, and check **Progress**.
5. Ask the **Orbit Buddy** chat (bottom right) a career or study question.

<p align="center"><img src="docs/screens/home.png" alt="Orbit home: a ring of technology logos that spin on scroll" width="860"></p>

---

## Contents

1. [The problem](#the-problem)
2. [The solution](#the-solution)
3. [Screens](#screens)
4. [Architecture](#architecture)
5. [How this maps to Design, Build, Operate](#how-this-maps-to-design-build-operate)
6. [Operational evidence](#operational-evidence)
7. [Security and privacy](#security-and-privacy)
8. [Run locally](#run-locally)
9. [Deploy](#deploy)
10. [Tests and CI](#tests-and-ci)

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

**Why it is explainable:** the career engine is deterministic, so the same answers always give the same ranking and every score shows its reasons. The whole app runs and is tested offline.

**How scoring works:** each career has weighted interests, work-style traits and required skills (`public/js/data.js`). `public/js/engine.js` compares them with the student's answers and self-rated or quiz-checked skills, then returns a fit score, the reasons behind it, the missing skills and a milestone order for the roadmap.

**Current limits:** progress lives only in one browser (no sync across devices). The 15 careers and the question bank are hand-written, so coverage is a starting set. The chat assistant is a separate n8n workflow and needs internet.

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

`npm test` (engine, security and hardening tests) passes, and the automated WCAG A/AA accessibility checks (axe) pass on every page in light and dark themes.

GitHub Actions runs the unit tests and the browser tests in Chromium, Firefox and WebKit on every push and pull request.

## Security and privacy

- No accounts, passwords or emails are collected. Progress stays in the student's browser (`localStorage`).
- Strict Content Security Policy, `nosniff`, no framing, and same-origin API requests only.
- The server holds no keys and no user data.
- The Orbit Buddy chat is an n8n widget. It sends only what the student types to the project's n8n workflow, so students should not share private details.

## Run locally

**You need:** Node.js 22.13 or newer (check with `node -v`) and git. There is no database to set up and no API key to get.

**1. Get the code**

```sh
git clone https://github.com/111Reihan/Infriqa-hackathon.git
cd Infriqa-hackathon
```

**2. Install and start**

```sh
npm install
npm start
```

**3. Open the app** at http://localhost:3000. The opening animation plays first: scroll, swipe, press Space or the down arrow to enter, or press Esc to skip it.

Useful details:

| Need | How |
|---|---|
| Use another port | `PORT=4000 npm start` (Windows PowerShell: `$env:PORT=4000; npm start`) |
| Stop the server | Press `Ctrl+C` in the terminal |
| Run in GitHub Codespaces | Run `npm install && npm start`, then open the forwarded port 3000 from the Ports tab |
| Port already in use | Stop the other program, or choose another `PORT` |
| `node: command not found` or an old Node version | Install Node 22.13+ from https://nodejs.org |

The app works offline once started. The chat bubble needs internet, because it talks to n8n.

**Project layout**

| Path | What it holds |
|---|---|
| `server.js` | Static file server and security headers |
| `lib/config.js` | Environment settings (port, base URL, host) |
| `public/` | The whole app: HTML pages, `css/`, `js/` and images |
| `public/js/engine.js` | The rule-based career engine (fit scores, gaps, roadmap, readiness) |
| `public/js/bank.js`, `data.js` | The question bank and the career and skill data |
| `test/` | Engine, security and hardening tests |
| `tools/` | Browser test runner and helper scripts |

## Deploy

The live app runs the Node server on Render. Free-plan limit: the site sleeps after about 15 minutes idle, so the first visit then takes about 30 seconds.

| Setting | Value |
|---|---|
| Build command | `npm ci` |
| Start command | `npm start` |
| Health check path | `/healthz` |
| Branch | `main`, with auto deploy on |

Set these environment variables on the host and never commit secrets:

| Variable | Purpose |
|---|---|
| `NODE_ENV=production`, `NODE_VERSION=22`, `TRUST_PROXY=1` | Production mode behind the host's proxy |
| `BASE_URL` | Public address, such as `https://infriqa-hackathon.onrender.com`. Must be https in production. |

`/healthz` shows that the process is up.

## Tests and CI

```sh
npm test                 # engine, security and hardening tests (about 10 seconds)
npm run test:e2e         # browser tests with accessibility checks
python3 tools/intro-check.py http://localhost:3000   # opening sequence; the server must be running
```

The browser tests need Playwright once: `pip install playwright && playwright install chromium`.

GitHub Actions runs the engine and security tests and the browser tests in Chromium, Firefox and WebKit on every push and pull request.
