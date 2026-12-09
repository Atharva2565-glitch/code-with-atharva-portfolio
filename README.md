# Code with Atharva — Portfolio

A responsive, animated, dark editorial-style developer portfolio built with plain HTML, CSS and JavaScript. Style follows the reference video: dotted boot loader (`BOOTING AGENTS n/12`), giant orange PORTFOLIO hero type with portrait, floating agent pills with an AGENTS ON/OFF widget, and scroll sections — **WORK THAT SHIPS.** → **BUILT FAST. SHIPPED REAL.** → **NOT JUST CODE.** → **LET'S WORK TOGETHER.**

## Run locally (Windows)

1. Open this folder in VS Code (or double-click `index.html`).
2. Use the Live Server extension, or just open `index.html` in your browser.
3. No npm install or build step is required.

## Customize

- **Your photo:** the hero uses `assets/portrait.jpg` (4:5 crop, compressed from the original `Cinematic Tech Portrait with Orange Halo.png` in the project root). To change it, replace that file (keep the same name) or update the `src` in the hero `<figure>` in `index.html`.
- **Resume:** `assets/resume.pdf` is a generated starter resume from this site's content — replace it with your real resume PDF (same filename) anytime.
- **Profiles:** LinkedIn (`linkedin.com/in/atharva-suryawanshi-081b632b9`), Instagram (`instagram.com/atharva__2565`), email `suryawanshiatharva623@gmail.com` — all wired in the Contact section.
- **Live stats:** hero repo/star counts auto-update from the GitHub API (cached 1 hour in the browser, static fallbacks offline).
- **New projects appear automatically:** any new public GitHub repo (not a fork/archived, up to 6 newest) is appended to the Work grid with title, description, language tag and a case-study popup — no editing needed. To *feature* a repo properly instead, copy one of the four hand-written `<article class="project-card">` blocks in `index.html`, change its number/title/bullets/tags/link, add a matching entry to `PROJECT_DETAILS` in `script.js`, and add the repo name (lowercase) to `FEATURED_REPOS` in `script.js` so it doesn't duplicate.
- **Contact links:** email, GitHub and LinkedIn are in the Contact section of `index.html` — add your real LinkedIn URL.
- **Projects:** edit the four project cards in the Work section; links point to the GitHub repos.
- Fonts load from Google Fonts (internet needed; system fallbacks included).

## Deploy on GitHub Pages

1. Create a repository (e.g. `code-with-atharva-portfolio`).
2. Upload `index.html`, `style.css`, `script.js` and the `assets` folder to the repo root.
3. **Settings → Pages → Build and deployment → Deploy from a branch**, choose `main` and `/ (root)`, Save.
4. Wait for GitHub Pages to publish — the URL appears in Pages settings.

## Current profile links

- GitHub: https://github.com/Atharva2565-glitch
- Live site: https://atharva2565-glitch.github.io/code-with-atharva-portfolio/

---

**CODE WITH ATHARVA** — Build. Experiment. Innovate.
