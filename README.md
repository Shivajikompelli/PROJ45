# HireRadar — Global Geospatial Hiring Intelligence Platform

[![Live Site](https://img.shields.io/badge/Live%20App-www.hireradar.site-0f172a?style=flat-square&logo=vercel)](https://www.hireradar.site)
[![React](https://img.shields.io/badge/React-19-2563eb?style=flat-square&logo=react)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-1d4ed8?style=flat-square&logo=typescript)](https://www.typescriptlang.org)
[![Supabase PostGIS](https://img.shields.io/badge/Supabase-PostGIS-047857?style=flat-square&logo=supabase)](https://supabase.com)
[![MapLibre GL](https://img.shields.io/badge/MapLibre%20GL-v6-0284c7?style=flat-square)](https://maplibre.org)
[![Python](https://img.shields.io/badge/Workers-Python%203.12-334155?style=flat-square&logo=python)](https://www.python.org)

**HireRadar** is a production geospatial hiring intelligence platform that maps **3,727+ IT and Non-IT companies** across India (**Hyderabad, Bengaluru, Pune, Chennai, Delhi NCR, Mumbai**) and **12 global tech economies** on an interactive street-level map.

Instead of sending students and engineers to expired aggregator listings, HireRadar ingests openings directly from official company career portals, deduplicates cross-posted roles deterministically, prunes closed links every 6 hours, and surfaces live hackathons and AI-verified layoff alerts in one place.

**Live Production App:** [https://www.hireradar.site](https://www.hireradar.site)

---

## Core Capabilities

### 1. Interactive Geospatial Map (`/map`)
- **Street-Level Vector Cartography:** Powered by MapLibre GL JS v6 with instant switching across **Streets**, **Voyager**, and **Light** basemaps.
- **PostGIS Spatial Queries:** Viewport-driven bounding-box queries (`get_companies_in_bounds`) debounced on `moveend`, with zoom-aware density scaling and country-balanced round-robin ranking at world zoom.
- **Worldwide Live Search & Auto-Caching:** Search any company globally via Wikidata + OpenStreetMap Nominatim, with on-demand ATS probing (Greenhouse, Lever, Ashby) and crowd-powered caching into Supabase.
- **Mobile-First Experience:** Compact 2-row floating mobile dock, touch-friendly **Filters & Hubs** bottom sheet, and slide-up company drawers.

### 2. 4-Tier Automated Ingestion & Deduplication (`workers/`)
- **Tier 1 (`ATS_DIRECT`):** Direct public JSON APIs for **Greenhouse**, **Lever**, **Ashby**, **SmartRecruiters**, **Amazon Jobs**, and **Oracle HCM**.
- **Tier 2 (`WORKDAY_PORTAL`):** Public Workday CXS endpoints for enterprise IT and Non-IT employers.
- **Tier 3 (`AGGREGATOR_API`):** **Adzuna India** and **Jooble** APIs (gracefully skipped when keys are absent).
- **Tier 4 (`LINKEDIN_GUEST`):** Rate-limited guest job search with backoff and closure detection.
- **Deterministic Deduplication:** Computes a `SHA-256` fingerprint on `company_id + normalized_title + normalized_city`, merges overlapping `source_list` provenance tags, and enforces an apply-URL trust hierarchy (`ATS_DIRECT` > `WORKDAY_PORTAL` > `AGGREGATOR_API` > `LINKEDIN_GUEST`).

### 3. Automated Stale-Job Pruning (`workers/reaper.py`)
- **Mark-and-Sweep:** Deactivates direct ATS/Workday postings absent from the latest `sync_run_id`.
- **Live Link Probing & TTL:** Probes aggregator/LinkedIn URLs for HTTP `404`/`410` or closure banners (`"no longer accepting applications"`, `"position has been filled"`), expires passed deadlines, and prunes unverified listings older than 21 days.
- **PostgreSQL Count Sync Trigger:** Automatically recalculates `fresher_count`, `intern_count`, and `total_open_roles` on `public.companies` whenever `job_intakes.is_active` changes, while preserving permanent directory pins.

### 4. Hackathons & AI-Verified Layoff Signals
- **Multi-Source Tech Events (`workers/ingest_events.py`):** Aggregates live hackathons and hiring challenges from **Devpost**, **Unstop**, **HackerEarth**, **Devfolio**, and **Luma**, with city geocoding and auto-expiry.
- **Layoff & Hiring-Freeze Intelligence (`workers/ingest_layoffs.py`):** Scans Google News RSS feeds and extracts structured severity/headcount signals using **Google Gemini** and **NVIDIA NIM** LLMs.

### 5. Auth, Cloud Watchlist, Job Tracker & DPDP Compliance
- **Browse-First Access:** Map, filters, and company drawers remain open without login; **Google OAuth** and Email/Password auth unlock cloud-synced **Saved Companies**, a personal **Job Tracker** (`Saved` / `Applied` / `Interviewing` / `Rejected`), and a 2-step career profile.
- **DPDP Privacy Controls:** Unbundled opt-in consents (`consent_recruiter_pool`, `consent_job_alerts`, `consent_partner_offers`), strict Row Level Security (`auth.uid() = user_id`), 1-click JSON data export, and dedicated `/privacy` and `/terms` pages.

### 6. Programmatic SEO & Performance
- **Fast Editorial Landing Page (`/`):** Zero-WebGL initial paint with preloaded WebP cartography and route-level `React.lazy` code splitting.
- **Search-Indexable Hubs:** Dedicated `/jobs/:city` and `/company/:slug` routes with Google-validated `JobPosting` and `Organization` JSON-LD schemas, plus a build-time generator (`scripts/generate_sitemap.ts`) outputting `public/sitemap.xml` (1,000+ URLs) and `public/robots.txt`.

---

## System Architecture

```mermaid
flowchart LR
    subgraph Client["Frontend (Vercel · React 19 + Vite 8)"]
        LP["Editorial Landing (/)"]
        MAP["Interactive Map (/map · MapLibre GL)"]
        SEO["SEO Hubs (/jobs/:city, /company/:slug)"]
    end

    subgraph DB["Supabase (PostgreSQL + PostGIS + Auth)"]
        RPC["get_companies_in_bounds RPC"]
        TABLES["companies · job_intakes · tech_events · layoff_events"]
        USER["user_profiles · user_saved_companies · user_applied_jobs"]
        TRG["sync_company_role_counts Trigger"]
    end

    subgraph CI["GitHub Actions (Every 6h / 12h)"]
        ATS["4-Tier Job Sync (workers/sync_pipeline.py)"]
        EVT["Hackathons Sync (workers/ingest_events.py)"]
        LAY["Layoff Scanner (Gemini + NVIDIA NIM)"]
        RPR["Stale-Job Reaper (workers/reaper.py)"]
    end

    LP --> MAP
    MAP --> RPC
    SEO --> TABLES
    MAP --> USER
    ATS --> TABLES
    EVT --> TABLES
    LAY --> TABLES
    RPR --> TABLES
    TABLES --> TRG
```

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons |
| **Geospatial & Maps** | MapLibre GL JS v6, PostGIS (`geography(Point, 4326)`, GIST indexes), OpenFreeMap & CARTO vector styles |
| **Backend & Auth** | Supabase (PostgreSQL, Row Level Security, RPC functions, Google OAuth) |
| **Ingestion & AI Workers** | Python 3.12, HTTPX, Google Gemini API, NVIDIA NIM API, Wikidata SPARQL |
| **Automation & Hosting** | GitHub Actions (scheduled cron workflows), Vercel (SPA + edge caching), Google Search Console & Analytics |

---

## Repository Structure

```text
.
├── .github/workflows/
│   ├── sync-hyderabad.yml          # 6-hour multi-city jobs, events, layoffs, reaper & weekly directory sync
│   └── sync_radar.yml              # 12-hour production ATS, events, layoffs & reaper pipeline
├── public/
│   ├── hero-map.webp               # Preloaded editorial daylight street map
│   ├── maplibre-gl-worker.mjs      # MapLibre GL v6 Web Worker
│   ├── robots.txt                  # Auto-generated crawler directives
│   └── sitemap.xml                 # Auto-generated 1,000+ URL sitemap
├── scripts/
│   └── generate_sitemap.ts         # Build-time SEO sitemap & robots generator
├── src/
│   ├── components/
│   │   ├── auth/                   # AuthModal, OnboardingModal, ProfileDashboardModal
│   │   ├── company/                # CompanyDrawer, RoleCard, LiveAtsBanner, LayoffsTab
│   │   ├── events/                 # HackathonsPanel
│   │   ├── map/                    # RadarMap, TopFilterBar, MobileFilterSheet, GlobalSearchBox, MapControls
│   │   ├── monetization/           # NativeAdCard, PipelineAuditModal
│   │   └── ui/                     # ModalShell, PageHeader, Badge
│   ├── hooks/                      # useAuthProfile, useGlobalSearch
│   ├── lib/                        # supabase.ts, radarApi.ts, authService.ts, globalDirectory.ts, liveJobCheck.ts
│   ├── pages/                      # LandingPage, CityJobsPage, CompanyProfilePage, PrivacyPage, TermsPage
│   ├── App.tsx                     # Interactive map application
│   └── Router.tsx                  # Code-split client router
├── supabase/
│   ├── schema.sql                  # PostGIS tables, triggers, RLS, and get_companies_in_bounds RPC
│   ├── auth_monetization_schema.sql# User profiles, DPDP consents, watchlists, job tracker, sponsored slots
│   └── track*.sql                  # Permanent directory, auto-cache RPC, and zoom-scaling migrations
└── workers/
    ├── handlers/                   # ATS, Workday, Amazon, Oracle HCM, Adzuna, Jooble, LinkedIn Guest handlers
    ├── pipeline/                   # Normalization, deduplication, and Supabase upsert loader
    ├── sync_pipeline.py            # Multi-city ingestion orchestrator
    ├── ingest_ats.py               # Direct ATS worker
    ├── ingest_directory.py         # 12-country Wikidata company directory builder
    ├── ingest_events.py            # Global & India hackathon aggregator
    ├── ingest_layoffs.py           # Gemini + NVIDIA NIM layoff intelligence scanner
    ├── reaper.py                   # Mark-and-sweep + 404/TTL stale-job pruner
    └── audit_pipeline.py           # CLI health & deduplication diagnostic tool
```

---

## Local Development

### 1. Frontend Setup

```bash
git clone https://github.com/Shivajikompelli/PROJ45.git
cd PROJ45
npm install
```

Create `.env.local` in the project root (the app also falls back to local seed data if Supabase keys are omitted):

```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

Run the development server or production build:

```bash
npm run dev      # Start Vite dev server
npm run build    # Generate sitemap + TypeScript check + production Vite build
npm run lint     # Run Oxlint checks
```

### 2. Database Setup (Supabase)

Run the SQL scripts in the Supabase SQL Editor in order:
1. `supabase/schema.sql`
2. `supabase/auth_monetization_schema.sql`
3. `supabase/track2_global_cache_rpc.sql`
4. `supabase/track3_zoom_scaling.sql`

### 3. Python Ingestion Workers

```bash
pip install -r workers/requirements.txt

# Run pipeline diagnostic audit (dry-run across all 4 tiers)
python3 -m workers.audit_pipeline

# Run multi-city job sync (requires SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY)
python3 -m workers.sync_pipeline --cities "Hyderabad,Bengaluru,Pune"

# Prune closed/expired jobs
python3 -m workers.reaper --max-link-checks 50
```

---

## Author

**K Shivaji Raghavendra Reddy**  
Java, Backend, AI & Full-Stack Engineer · Hyderabad, India

- **Live App:** [https://www.hireradar.site](https://www.hireradar.site)
- **LinkedIn:** [linkedin.com/in/kompelllishivajiraghavendrareddy](https://www.linkedin.com/in/kompelllishivajiraghavendrareddy/)
- **GitHub:** [@Shivajikompelli](https://github.com/Shivajikompelli)
