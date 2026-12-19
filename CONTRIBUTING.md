# Contributing to HireRadar

Thank you for your interest in contributing to **HireRadar** ([www.hireradar.site](https://www.hireradar.site))! Whether you're adding a new ATS/job-board handler, fixing a map or mobile UI bug, improving SEO pages, or refining documentation, your contributions are welcome.

Please note that this project follows our [Code of Conduct](./CODE_OF_CONDUCT.md). By participating, you agree to uphold it.

---

## 1. Fork & Clone the Repository

1. Click **Fork** at the top-right of [github.com/Shivajikompelli/PROJ45](https://github.com/Shivajikompelli/PROJ45).
2. Clone your fork locally and add the upstream remote:

```bash
git clone https://github.com/<your-username>/PROJ45.git
cd PROJ45
git remote add upstream https://github.com/Shivajikompelli/PROJ45.git
```

---

## 2. Create a Feature or Fix Branch

Always branch off an up-to-date `main` branch using a clear, descriptive branch name:

```bash
git checkout main
git pull upstream main
git checkout -b feat/short-description   # or fix/short-description, docs/short-description
```

---

## 3. Local Setup

### Frontend (React 19 + Vite 8 + TypeScript + Tailwind CSS v4)

```bash
npm install
npm run dev
```

*(Optional)* Create a `.env.local` file if you want to connect to your own Supabase instance. If omitted, the app automatically falls back to local mock seed data:

```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

### Python Ingestion Workers (`workers/`)

```bash
pip install -r workers/requirements.txt

# Dry-run audit across all 4 ingestion tiers (no DB writes required)
python3 -m workers.audit_pipeline
```

---

## 4. Run Quality Checks Before Committing

Every pull request must pass linting, TypeScript strict checks, and a full production build (which also regenerates `public/sitemap.xml` and `public/robots.txt`):

```bash
# 1. Lint with Oxlint
npm run lint

# 2. Type-check with TypeScript (tsc)
npx tsc -b --noEmit

# 3. Full production build (sitemap + tsc + Vite bundle)
npm run build
```

If you modified Python worker code under `workers/`, verify module imports and dry-run CLI execution:

```bash
python3 -m workers.ingest_ats --help
python3 -m workers.reaper --help
python3 -m workers.audit_pipeline
```

---

## 5. Commit & Open a Pull Request

1. Stage and commit your changes with a clear [Conventional Commit](https://www.conventionalcommits.org/) message (`feat:`, `fix:`, `perf:`, `docs:`, `chore:`):

```bash
git add <changed-files>
git commit -m "feat(map): add city hub filter shortcut"
```

2. Push your branch to your fork:

```bash
git push origin feat/short-description
```

3. Open a **Pull Request** against `Shivajikompelli/PROJ45` (`main` branch) on GitHub:
   - Summarize **what** changed and **why**.
   - Include before/after **screenshots** for any UI, map, or mobile layout changes.
   - Confirm that `npm run lint`, `npx tsc -b`, and `npm run build` pass without errors.
   - Never commit `.env.local`, API keys, or service-role tokens.

---

## Reporting Bugs & Suggesting Features

Found a broken career portal link, a missing company hub, or a UI issue? Open an issue on GitHub with:
- Steps to reproduce (and device/browser if UI-related)
- Expected vs. actual behavior
- Screenshots or error logs if applicable
