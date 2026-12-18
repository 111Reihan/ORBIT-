<div align="center">

# Orbit

### Career guidance for students: find a career that fits, then follow a plan to reach it.

**[Live app](https://infriqa-hackathon.onrender.com)** · **[Architecture](#architecture)** · **[Run locally](#run-locally)**

Infriqa Hackathon 2026 submission

</div>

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
11. [Hackathon provenance](#hackathon-provenance)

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

GitHub Actions runs the unit tests and the browser tests in Chromium, Firefox and WebKit on every push and pull request.

## Hackathon provenance

Orbit existed before the Infriqa challenge ([original project](https://github.com/111Reihan/Orbit)). This repository is the hackathon working copy and keeps the original product and its tests.

**Work done during the event:**

- A scroll-driven opening that merges into the app, a new orbit logo, and a logo ring that spins on scroll.
- A top-right profile menu, a cleaner top bar, and one consistent dark look across all pages.
- Hardened tests and CI across three browsers, accessibility fixes, and the production deployment.

The git history shows the dates of each change.
