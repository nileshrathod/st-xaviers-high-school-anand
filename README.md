# St. Xavier's High School, Gamdi-Anand — Bilingual Website & CMS

A complete, responsive, low-cost bilingual (**English** and **ગુજરાતી**) school website, historical photo archive, interactive events calendar, YouTube video gallery, staff directory, and role-based administration CMS built as a voluntary alumni contribution for **St. Xavier's High School, Gamdi-Anand, Anand, Gujarat, India**.

> **Status:** Draft volunteer portal awaiting formal review, content verification, and endorsement by authorized representatives of St. Xavier's High School, Gamdi-Anand.

---

## Core Capabilities

- **Full Bilingual Experience (English & ગુજરાતી):** Centralized `src/i18n/en.json` and `src/i18n/gu.json` UI dictionaries, bilingual content records (`title.en`/`title.gu`, `description.en`/`description.gu`), automatic English fallback, Noto Sans Gujarati typography, and persisted language selection.
- **Automatic Dark & Light Themes:** Detects `prefers-color-scheme` on first visit without initial paint flash, supports manual override persisted in `localStorage`, and follows system changes when no manual override is set.
- **Public School Pages:** Home, About the School, Events & Activities (search/year/category/date filters + pagination), interactive Events Calendar (sourced live from published events + `.ics` iCalendar download), Historical Photo Gallery (paginated albums + accessible keyboard lightbox), YouTube Video Gallery (privacy-enhanced `youtube-nocookie.com` click-to-load embeds + fallback links), Staff Directory (verified qualifications only), Notices & Announcements, Contact & Location (campus map + Google Maps directions + inquiry form), and custom 404 page.
- **Role-Based Administration (`/admin`):** Server-side `scrypt` password hashing, HMAC-SHA256 Bearer sessions held strictly in browser memory, one-time first-run Super Admin setup, RBAC (`super_admin`, `content_admin`, `editor`), bilingual Preview before publishing, EXIF-stripping photo uploads, Pending → Approved → Published safeguarding workflow, YouTube URL validator, destructive-action confirmations, and Audit Log.
- **Zero-Cost Local Development & Cloudflare Production Architecture:** Runs locally with zero paid services, API keys, or cloud accounts; builds cleanly for **Cloudflare Pages + D1 + R2**.

---

## Local Development

### Prerequisites
- Node.js 20+ and npm

### Setup & Run
```bash
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:3000`.

- Public school content is served from `/api/public/site` (backed by `.local-dev-data/school-db.json` in local dev, excluded from Git).
- Uploaded media is stored locally under `.local-dev-data/uploads/` using the same `school-media/...` object-key prefixes designed for Cloudflare R2.
- Visit `/admin` to claim the one-time First-Run Super Administrator account (or configure `ADMIN_SUPER_EMAIL` and `ADMIN_SUPER_PASSWORD` in `.env` on the server).

### Build & Type-Check
```bash
npm run lint
npm run build
```

`npm run build` produces the production bundle in `dist/` (including `404.html` and `.nojekyll` for GitHub Pages SPA routing).

---

## Publish & Host on GitHub Pages (Free Hosting)

This repository includes an automatic GitHub Actions workflow (`.github/workflows/deploy-github-pages.yml`) that builds the website with the correct repository base path and deploys all pages, real school photo galleries, YouTube videos, and the Board Results DataTable directly to GitHub Pages.

1. Push this project to a GitHub repository (on the `main` branch).
2. In your GitHub repository, open **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. Wait ~1–2 minutes for the **Deploy to GitHub Pages** workflow in the **Actions** tab to finish, then open your live GitHub Pages or custom domain/subdomain URL. If you add or remove a custom domain later in **Settings → Pages**, re-run the **Deploy to GitHub Pages** workflow once so the build picks up the updated base path automatically.

> **Note:** GitHub Pages hosts the complete public bilingual website (Home, About, Events, Calendar, 7 Photo Galleries, 10 YouTube Videos, Board Results DataTable, Staff, Notices, and Contact). To enable live server-side `/admin` editing and photo uploads in production, deploy the same repository to **Cloudflare Pages + D1 + R2** (free tier) using [`docs/CLOUDFLARE_DEPLOYMENT_AND_COSTS.md`](docs/CLOUDFLARE_DEPLOYMENT_AND_COSTS.md).

---

## Documentation Index

- **Content Research & Source Verification Register:** [`docs/RESEARCH_AND_SOURCE_REGISTER.md`](docs/RESEARCH_AND_SOURCE_REGISTER.md)
- **Unverified Facts & Placeholders Requiring School Approval:** [`docs/UNVERIFIED_PLACEHOLDERS.md`](docs/UNVERIFIED_PLACEHOLDERS.md)
- **Cloudflare Pages, D1, R2, Auth, Domain, Backups & Cost Guide:** [`docs/CLOUDFLARE_DEPLOYMENT_AND_COSTS.md`](docs/CLOUDFLARE_DEPLOYMENT_AND_COSTS.md)
- **Privacy & Child Safeguarding Governance:** [`docs/PRIVACY_AND_SAFEGUARDING.md`](docs/PRIVACY_AND_SAFEGUARDING.md)
- **Database Schema (Cloudflare D1 SQLite):** [`migrations/0001_initial_schema.sql`](migrations/0001_initial_schema.sql)
