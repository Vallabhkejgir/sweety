# Sweety — Blood Glucose Tracker

Sweety is a full-stack personal blood glucose monitoring web application built with **Node.js, Express, PostgreSQL, Redis/BullMQ, and React**. Patients can register and sign in securely, log up to 4 meal-slotted blood glucose readings per day (`mg/dl`), manage their reading history, and inspect **Daily**, **Month-to-Date**, and **Previous Month** reports with interactive trend charts. Assigned doctors can sign into the read-only **Doctor Portal** to monitor adherence and review their assigned patients' reports.

---

## Screenshots

### Patient Dashboard (Desktop — 1440px)
Today's progress bar (`X of 4 readings`), 4 interactive meal slot cards, daily summary cards, and a compact 7-day glucose trend chart.

![Sweety Patient Dashboard](docs/screenshots/dashboard.png)

### Reading History & Filtering
Date-range and meal-slot filters, preserved pagination across edits/deletes, accessible delete confirmation modal, and responsive card layout on mobile viewports.

![Sweety Reading History](docs/screenshots/history.png)

### Glucose Reports (Daily, Month-to-Date & Previous Month)
Exact reporting date range, summary cards formatted to 1 decimal place, Recharts trend chart with `Daily average` / `By meal slot` toggle, and honest missing-day gaps (`connectNulls={false}`).

![Sweety Glucose Reports](docs/screenshots/reports.png)

### Doctor Portal (Assigned Patients & Reminders)
Read-only cohort overview restricted strictly to assigned patients (`doctor_patients`), doctor-scoped reminder checks, and drill-down reports.

![Sweety Doctor Portal](docs/screenshots/doctor-portal.png)

### Responsive Mobile Dashboard (375px)
Zero horizontal overflow with stacked meal cards, 2x2 summary grid, and mobile-friendly navigation.

<img src="docs/screenshots/mobile-dashboard.png" alt="Sweety Mobile Dashboard" width="375" />

---

## Architecture & Database Schema

Sweety uses a **feature-based modular monolith** (`server/src/modules/{auth,readings,reports,reminders,doctor}` + `server/src/jobs/` + `client/src/features/{auth,readings,reports,doctor}`):

### System Architecture

```mermaid
flowchart LR
    subgraph Client["React 19 + Vite SPA"]
        UI["Pages & Design System<br/>(Dashboard, History, Reports, Doctor)"]
        TQ["TanStack Query<br/>(User-Scoped Keys & AbortSignal)"]
        RC["Recharts<br/>(7-Day & Monthly Trends)"]
        UI --> TQ
        UI --> RC
    end

    subgraph API["Express 5 Modular Monolith (Node.js 22)"]
        SEC["Helmet CSP · CORS · Origin Check<br/>Auth Rate Limiter · Error Redaction"]
        AUTH["Sessions & RBAC<br/>(PATIENT / DOCTOR)"]
        MOD["Feature Modules<br/>(auth · readings · reports · reminders · doctor)"]
        SEC --> AUTH --> MOD
    end

    subgraph Data["Persistence, Cache & Background Jobs"]
        PG[("PostgreSQL 16<br/>Row Locks, Constraints,<br/>Sessions & Migrations")]
        RD[("Redis 7<br/>Versioned Report Cache (v2)<br/>& Stale-Write Guard")]
        BQ["BullMQ Worker<br/>(Daily Reminders, 3x Backoff,<br/>Bounded Retention)"]
    end

    TQ -->|"/api/* (HTTP-only Cookie)"| SEC
    MOD -->|"Parameterized SQL"| PG
    MOD -->|"HIT / MISS / BYPASS"| RD
    MOD -->|"Doctor-Scoped / Cron Enqueue"| BQ
    BQ -->|"Idempotent Logs"| PG
    BQ -.-> RD
```

### Database Schema (ERD)

```mermaid
erDiagram
    users {
        uuid id PK
        varchar name
        varchar email UK
        varchar password_hash
        varchar role "PATIENT | DOCTOR"
        timestamptz created_at
        timestamptz updated_at
    }

    readings {
        uuid id PK
        uuid user_id FK
        date reading_date
        varchar time_slot "MORNING_FASTING | AFTER_BREAKFAST | AFTER_LUNCH | AFTER_DINNER"
        smallint glucose_value "CHECK 40..600"
        timestamptz created_at
        timestamptz updated_at
    }

    doctor_patients {
        uuid doctor_id PK,FK
        uuid patient_id PK,FK
        timestamptz assigned_at
    }

    reminder_logs {
        uuid id PK
        uuid user_id FK
        date reminder_date
        smallint reading_count "CHECK 0..3"
        text message
        varchar job_id
        timestamptz created_at
    }

    session {
        varchar sid PK
        json sess
        timestamp expire
    }

    users ||--o{ readings : "logs (UNIQUE user_id, reading_date, time_slot)"
    users ||--o{ reminder_logs : "receives (UNIQUE user_id, reminder_date)"
    users ||--o{ doctor_patients : "doctor_id"
    users ||--o{ doctor_patients : "patient_id"
```

### Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite, Tailwind CSS v4, React Router, TanStack Query, Zod, Recharts |
| Backend | Node.js 22 (ESM), Express 5, Zod, `bcrypt`, `express-session`, `connect-pg-simple`, `helmet`, `express-rate-limit` |
| Database | PostgreSQL 16 + `pg` (`node-postgres`, parameterized SQL, `DATE` OID 1082 string parser, row-level locking) |
| Cache & Queue | Redis 7 + `ioredis` (versioned report cache) + `bullmq` (daily reminder worker with retries & graceful shutdown) |
| Testing & CI | Vitest, Supertest (`sweety_test`), React Testing Library (`jsdom`), GitHub Actions (`.github/workflows/ci.yml`) |
| Containers | Multi-stage `Dockerfile` & `docker-compose.yml` |

---

## Features

### Mandatory Features
- **Authentication, Security & Isolation**
  - Sign up with name, email, and password; login and logout.
  - Passwords hashed with `bcrypt` (cost factor 12) and bounded to bcrypt's 72-byte UTF-8 limit.
  - PostgreSQL-backed HTTP-only session cookies (`express-session` + `connect-pg-simple`), session ID regeneration on login/register, `secure` cookies enabled automatically behind HTTPS in production, strict Helmet Content Security Policy compatible with the Vite SPA, rate limiting on login/registration, credential redaction in server logs, and strict per-user scoping on every query (`404` on cross-user reading IDs).
  - Production startup (`NODE_ENV=production`) requires explicit `DATABASE_URL` and strong `SESSION_SECRET` (`>= 32` chars, placeholder defaults rejected) and explicitly disables `SEED_ON_BOOT`.
- **Blood Glucose Reading Management (CRUD & Concurrency)**
  - Record, view, edit, and delete readings across 4 fixed daily slots (`Morning (fasting)`, `After breakfast`, `After lunch`, `After dinner`).
  - Interactive Dashboard with **Today's Progress** (`X of 4` + progress bar), 4 clickable meal slot cards, disabled creation when all 4 slots are filled (while editing remains available), and a compact 7-day trend chart.
  - Auto-selects the next available meal slot for the selected date, disables occupied slots (excluding the reading currently being edited), preserves input values on API errors, disables submit while pending, shows accessible toast notifications and delete confirmation modals, preserves pagination/filters across mutations, and steps back a page automatically when deleting the last item on a page.
  - **5 Validation Rules** enforced in React, Express/Zod, and PostgreSQL constraints (`UNIQUE (user_id, reading_date, time_slot)` + `SELECT ... FOR UPDATE` per-user serialization + PostgreSQL `23505` -> HTTP `409`):
    1. Value is required (`"Please enter a glucose value."`)
    2. Value must be a whole number between 40 and 600 (`"Please enter a whole number."` / `"Value must be between 40 and 600 mg/dl."`)
    3. Only one reading per slot per day (`"You already have an After lunch reading for this date."`)
    4. Maximum 4 readings per day (`"You can add only 4 readings per day."`) — checked *before* duplicate slot so a 5th submission on a full day reports the daily limit accurately, while editing an existing reading on a 4/4 day remains allowed
    5. Date cannot be in the future (`"Date cannot be in the future."`)
- **Reporting & Analytics**
  - **Daily report:** Exact date, highest, lowest, average (1 decimal place, e.g. `120.0`), reading count, and chronological slot list.
  - **Month-to-Date report:** 1st of the selected month through the selected date (inclusive).
  - **Previous Month report** *(UI label: **Previous Month**; API endpoint preserved at `GET /api/reports/monthly`)*: Entire preceding calendar month (handles 28/29/30/31-day months, leap years, and Jan → Dec year rollovers).
  - Averages are computed directly across individual readings in SQL (never averages of daily averages), missing days remain `null` with `connectNulls={false}`, and empty periods include an action to add a reading.

### Implemented Bonus Features (All 7 Completed)
1. **Pagination & Filtering:** `GET /api/readings?page=1&limit=20` with date-range (`from`, `to`) and `slot` filters, preserved pagination state, and mobile card views.
2. **Trend Charts (Recharts):** 7-day Dashboard trend chart plus Month-to-Date and Previous Month line charts with a **Daily average / By meal slot** toggle, formatted tooltips with date/slot/`mg/dl`, and honest gap rendering (`connectNulls={false}`).
3. **Docker Compose:** Multi-stage `Dockerfile` + `docker-compose.yml` running PostgreSQL 16, Redis 7 (both with healthchecks), and the unified Express + compiled React app on port `4000`.
4. **Automated Frontend & Backend Tests + CI:** Vitest + Supertest backend suite and React Testing Library frontend suite covering boundary values (`39`, `40`, `600`, `601`, decimals, empty/whitespace), concurrent submissions, full-day edits, account isolation, leap years, Jan → Dec rollovers, cache states, reminder idempotency, and security hardening — automated via GitHub Actions (`.github/workflows/ci.yml`) with PostgreSQL 16 and Redis 7 service containers.
5. **Redis Versioned Report Caching (`ioredis`):** Daily, Month-to-Date, and Previous Month reports (shared cleanly across patient and authorized doctor views) are cached using keys containing patient ID, per-user cache version, report type, and normalized date range (`startDate:endDate`, so different reference dates within the same month share the same Previous Month cache entry). Mutations increment the user's cache version and clear tracked keys (`SMEMBERS` + `DEL`), preventing stale in-flight report queries from repopulating invalidated entries. Redis outages degrade gracefully (`X-Cache: BYPASS`).
6. **BullMQ Daily Reminder Worker (`bullmq`):** Dedicated queue (`sweety-daily-reminders`) and worker with configurable cron (`REMINDER_CRON`), 3 retry attempts with exponential backoff, bounded completed/failed job retention, conflict-safe idempotent inserts (`UNIQUE (user_id, reminder_date)` + `ON CONFLICT DO NOTHING`), automatic exclusion of doctors and 4/4 patients, doctor-scoped manual runs (`doctor_patients`), and graceful shutdown closing BullMQ workers, Redis connections, and PostgreSQL pools.
7. **Doctor Role & Assigned Patient Reports:** RBAC (`users.role IN ('PATIENT', 'DOCTOR')` + `doctor_patients`). Public sign-up always creates `PATIENT` accounts; `DOCTOR` accounts use the read-only **Doctor Portal** (`/doctor`), and `doctor_patients` authorization executes *before* any cached or uncached report lookup (`403 PATIENT_NOT_ASSIGNED` for unassigned patients).

---

## Quick Start with Docker Compose

```bash
docker compose up --build
```

This starts PostgreSQL 16 and Redis 7, runs database migrations on container boot, starts the BullMQ daily reminder worker (`ENABLE_REMINDER_WORKER=true`), and serves Sweety at **http://localhost:4000**.

Demo seeding is explicitly disabled in production containers (`SEED_ON_BOOT=false`, enforced by `server/src/config/env.js`). To populate the local Compose database with demo patient and doctor accounts for evaluation, run the seed script once in non-production mode:

```bash
docker compose exec -e NODE_ENV=development app node server/src/database/seed.js
```

> **Production deployment note:** Override `POSTGRES_PASSWORD` and `SESSION_SECRET` (minimum 32 random characters, non-placeholder) via environment variables, and set `COOKIE_SECURE=true` when serving behind HTTPS.

---

## Local Development Setup

### Prerequisites
- Node.js 22+ and npm 10+
- PostgreSQL 16+ running locally
- Redis 7+ *(optional locally — when `REDIS_URL` is unset, reports bypass cache gracefully and reminder checks can run via `npm run job:reminders` or the Doctor Portal inline fallback)*

### 1. Clone and install dependencies
```bash
git clone https://github.com/Vallabhkejgir/sweety.git
cd sweety
npm install
npm run install:all
```

### 2. Configure environment variables
Copy `.env.example` to `.env` and update your PostgreSQL (and optional Redis) credentials if needed:
```bash
cp .env.example .env
```

All 13 environment variables parsed by `server/src/config/env.js` are documented in `.env.example`:
- `NODE_ENV` — Runtime mode (`development` | `test` | `production`)
- `PORT` — API port (default `4000`)
- `APP_TIMEZONE` — IANA timezone used for calendar "today" validation and reminder cron (default `Asia/Kolkata`)
- `COOKIE_SECURE` — Defaults to `true` in production (HTTPS) and `false` in development (HTTP)
- `DATABASE_URL` — PostgreSQL connection string (strictly required in production)
- `TEST_DATABASE_URL` — Dedicated PostgreSQL database for automated tests (`sweety_test`)
- `SESSION_SECRET` — Session signing secret (strictly required in production: `>= 32` chars, placeholder defaults rejected)
- `CLIENT_ORIGIN` — Allowed browser origin for CORS/CSRF checks in development (default `http://localhost:5173`)
- `SEED_ON_BOOT` — Demo seeding flag (explicitly rejected when `NODE_ENV=production`)
- `REDIS_URL` — Optional Redis connection string (e.g. `redis://localhost:6379`); leave empty to disable Redis locally
- `REPORT_CACHE_TTL_SECONDS` — Report cache TTL in seconds (default `300`, range `10`–`86400`)
- `ENABLE_REMINDER_WORKER` — Set `true` (with `REDIS_URL`) to start the BullMQ reminder worker on server boot
- `REMINDER_CRON` — Cron expression for the daily reminder scheduler (default `0 20 * * *`, 8:00 PM daily)

### 3. Create databases, run migrations, and seed demo data
Create the two databases in PostgreSQL:
```sql
CREATE DATABASE sweety;
CREATE DATABASE sweety_test;
```

Run migrations and seed demo accounts and readings (both commands are idempotent and safe to re-run):
```bash
npm run db:migrate
npm run db:seed
```

To run the daily reminder check on demand from the CLI (optional `YYYY-MM-DD` date argument defaults to today):
```bash
npm run job:reminders
```

### Demo Credentials
The seed script generates realistic readings **relative to today's date** across the entire previous calendar month, month-to-date, and today:

| Account | Role | Email | Password | Notes |
|---|---|---|---|---|
| Aarav Sharma | `PATIENT` | `demo@sweety.app` | `DemoPass123!` | 2/4 readings today; assigned to Dr. Meera |
| Priya Nair | `PATIENT` | `priya@sweety.app` | `DemoPass123!` | 3/4 readings today; assigned to Dr. Meera |
| Alex Verma | `PATIENT` | `alex@sweety.app` | `DemoPass123!` | 2/4 readings today; **unassigned** (doctor isolation check) |
| Dr. Meera Kulkarni | `DOCTOR` | `doctor@sweety.app` | `DemoPass123!` | Assigned Aarav & Priya in Doctor Portal |

### 4. Run server and client
Run both concurrently from the repository root:
```bash
npm run dev
```
- React frontend: **http://localhost:5173** (proxies `/api` to Express)
- Express API: **http://localhost:4000**

### 5. Run automated tests and production build
```bash
# Run all server + client tests
npm test

# Or run individually
npm run test:server
npm run test:client

# Build production frontend bundle
npm run build
```

GitHub Actions (`.github/workflows/ci.yml`) runs migrations, backend tests (with live PostgreSQL 16 and Redis 7 service containers), frontend tests, and the Vite production build on every push and pull request.

---

## API Summary

All API routes live under `/api` and return a consistent error envelope `{ error: { code, message, fieldErrors? } }`.

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Health check (`SELECT 1` + Redis status: `connected` / `disabled` / `unavailable`) |
| `POST` | `/api/auth/register` | Create `PATIENT` account & start session (rate-limited) |
| `POST` | `/api/auth/login` | Authenticate (`PATIENT` or `DOCTOR`) & start session (rate-limited) |
| `POST` | `/api/auth/logout` | Destroy session & clear cookie |
| `GET` | `/api/auth/me` | Return authenticated user including `role` |
| `POST` | `/api/readings` | Create reading (serialized per user, enforces all 5 rules, bumps report cache version) |
| `GET` | `/api/readings` | Paginated & filtered list (`?page=1&limit=20&from=&to=&slot=`) |
| `GET` | `/api/readings/:id` | Get owned reading (`404` if not owned) |
| `PATCH` | `/api/readings/:id` | Edit date, slot, or value (serialized transaction, bumps report cache version) |
| `DELETE` | `/api/readings/:id` | Permanently delete owned reading (bumps report cache version) |
| `GET` | `/api/reports/daily?date=YYYY-MM-DD` | Daily stats + readings list (Redis-cached, `X-Cache` header) |
| `GET` | `/api/reports/month-to-date?date=YYYY-MM-DD` | 1st of month through selected date + `dailySeries` (Redis-cached) |
| `GET` | `/api/reports/monthly?date=YYYY-MM-DD` | Entire previous calendar month ("Previous Month" in UI) + `dailySeries` (Redis-cached) |
| `GET` | `/api/reminders` | Recent daily reminder logs for the authenticated patient |
| `GET` | `/api/doctor/patients` | `DOCTOR` only: assigned patient roster + cohort summary |
| `GET` | `/api/doctor/patients/:patientId/reports/daily` | `DOCTOR` only: assigned patient daily report (`403` before cache if unassigned) |
| `GET` | `/api/doctor/patients/:patientId/reports/month-to-date` | `DOCTOR` only: assigned patient month-to-date report |
| `GET` | `/api/doctor/patients/:patientId/reports/monthly` | `DOCTOR` only: assigned patient previous-month report |
| `GET` | `/api/doctor/reminders` | `DOCTOR` only: recent reminder logs for assigned patients |
| `POST` | `/api/doctor/reminders/run` | `DOCTOR` only: enqueue (BullMQ) or run daily reminder check scoped to assigned patients |

---

## Notes — Assumptions & Future Improvements

### Assumptions
1. **Database choice:** PostgreSQL is used as the primary datastore (for users, readings, doctor-patient assignments, reminder logs, and server-side sessions), alongside Redis for versioned report caching and BullMQ job queues.
2. **Calendar timezone:** Future-date validation and scheduled daily reminder runs use `APP_TIMEZONE` (default `Asia/Kolkata`) via `Intl.DateTimeFormat('en-CA')` so local machines and UTC containers agree deterministically on "today".
3. **PostgreSQL `DATE` fidelity:** `pg.types.setTypeParser(1082, (val) => val)` keeps `DATE` columns as exact `YYYY-MM-DD` strings, preventing JS `Date` timezone off-by-one shifts.
4. **Report statistics:** Averages are arithmetic means across all recorded individual readings in the period (rounded to 1 decimal and displayed as e.g. `120.0`); missing days/slots remain `null` rather than `0`. Sweety presents objective logged values without medical interpretations or treatment advice.
5. **Previous Month report definition:** Strictly covers the entire previous calendar month relative to the selected reference date (e.g., selecting `15 Oct 2026` reports `1 Sep 2026 – 30 Sep 2026`; selecting `10 Jan 2026` reports `1 Dec 2025 – 31 Dec 2025`). The backend endpoint remains `GET /api/reports/monthly` for API compatibility.
6. **Daily limit vs. duplicate slot:** When a user already has 4 readings on a given date, attempting to add a 5th returns `"You can add only 4 readings per day."` (`409`), while editing an existing reading on that 4/4 day remains permitted.
7. **Doctor account provisioning:** Public sign-up (`/api/auth/register`) always creates `PATIENT` accounts so users cannot self-elevate to `DOCTOR`.
8. **Optional Redis in local dev:** Redis is wired in Docker Compose (`redis:7-alpine`) and CI, while local runs without `REDIS_URL` degrade cleanly (`X-Cache: BYPASS` and inline reminder fallback).
9. **Deletion:** Hard delete after explicit accessible modal confirmation.

### What Could Be Improved With More Time
- **Clinical export:** Export monthly logs to CSV/PDF for clinic visits.
- **Patient-initiated doctor invitations:** Add an invite/consent workflow so patients can grant and revoke doctor access directly from the UI with an access audit trail.
- **Email/push reminder channels:** Extend the BullMQ daily reminder processor to dispatch real email/SMS/push notifications in addition to persisting `reminder_logs`.
- **Observability:** Add structured JSON request logging, BullMQ dead-letter monitoring, and cache hit-rate metrics.
