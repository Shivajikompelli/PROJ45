# HireRadar — Secrets & Environment Setup Guide

Never commit real API keys or tokens to Git. Configure them in **Vercel** (for the web app) and **GitHub Actions Secrets** (for the automated 6-hour ingestion cron).

---

## 1. Vercel Environment Variables (Frontend)
Go to **Vercel Dashboard → `hire-radar` → Settings → Environment Variables** and add:

| Name | Where to Get It | Required |
| :--- | :--- | :---: |
| `VITE_SUPABASE_URL` | Supabase Dashboard → Project Settings → API → Project URL | Yes |
| `VITE_SUPABASE_ANON_KEY` | Supabase Dashboard → Project Settings → API Keys → Publishable / Anon key | Yes |

---

## 2. GitHub Actions Secrets (Automated Ingestion Workers)
Go to **https://github.com/Shivajikompelli/PROJ45/settings/secrets/actions** → **New repository secret** and add:

| Secret Name | Where to Get It | Required |
| :--- | :--- | :---: |
| `SUPABASE_URL` | Same Supabase Project URL (`https://ujeveqssanxrkvrnwhlw.supabase.co`) | Yes |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Dashboard → Project Settings → API Keys → **Secret key** (`sb_secret_...`) or legacy `service_role` JWT | Yes |
| `ADZUNA_APP_ID` | https://developer.adzuna.com/ → Applications → Application ID | Recommended |
| `ADZUNA_APP_KEY` | https://developer.adzuna.com/ → Applications → Application Key | Recommended |
| `RAPIDAPI_KEY` | https://rapidapi.com/ → JSearch → `X-RapidAPI-Key` | Optional |
| `OPENAI_API_KEY` | Any OpenAI-compatible API key (for LLM layoff extraction; falls back to regex if omitted) | Optional |
| `OPENAI_BASE_URL` | Defaults to `https://api.openai.com/v1` (override for Groq / OpenRouter / Gemini OpenAI-compat) | Optional |
| `OPENAI_MODEL` | Defaults to `gpt-4o-mini` | Optional |

---

## 3. Security Checklist
- Rotate the Adzuna and RapidAPI keys that were shared during initial testing before adding them to GitHub Secrets.
- After pushing, you can also revoke the temporary fine-grained GitHub PAT if you connect the repo via an Antigravity Project.
