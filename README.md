# Sweety — Blood Glucose Tracker

Sweety is a full-stack personal blood glucose monitoring web application built with **Node.js, Express, PostgreSQL, Redis/BullMQ, and React**. Patients can register and sign in securely, log up to 4 meal-slotted blood glucose readings per day (`mg/dl`), manage their history, and inspect Daily, Month-to-Date, and Previous-Month reports with interactive trend charts. Assigned doctors can sign into the read-only Doctor Portal to monitor adherence and review their assigned patients' reports.

---

## Features

### Mandatory Features
- **Authentication & Isolation**
  - Sign up with name, email, and password; login and logout.
  - Passwords hashed with `bcrypt` (cost factor 12) and bounded to bcrypt's 72-byte UTF-8 limit.
  - PostgreSQL-backed HTTP-only session cookies (`express-session` + `connect-pg-simple`), session ID regeneration on login/register, and strict per-user scoping on every query (`404` on cross-user reading IDs).
- **Blood Glucose Reading Management (CRUD)**
  - Record, view, edit, and delete readings across 4 fixed daily slots:
    - `Morning (fasting)`
    - `After breakfast`
    - `After lunch`
    - `After dinner`
  - **5 Validation Rules** enforced in the React UI, Express/Zod API, and PostgreSQL constraints:
    1. Value is required (`"Please enter a glucose value."`)
    2. Value must be a whole number between 40 and 600 (`"Please enter a whole number."` / `"Value must be between 40 and 600 mg/dl."`)
    3. Only one reading per slot per day (`"You already have an After lunch reading for this date."`)
    4. Maximum 4 readings per day (`"You can add only 4 readings per day."`) — checked *before* duplicate slot so a 5th submission on a full day reports the daily limit accurately, while editing an existing reading on a 4/4 day remains allowed
    5. Date cannot be in the future (`"Date cannot be in the future."`)
- **Reporting**
  - **Daily report:** Highest, lowest, average (rounded to 1 decimal), reading count, and chronological list of each reading with its slot.
  - **Month-to-Date report:** 1st of the selected month through the selected date (inclusive).
  - **Monthly report:** Entire preceding calendar month (handles 28/29/30/31-day months, leap years, and Jan → Dec year rollovers).
  - Friendly empty states whenever a selected period has zero readings.

### Implemented Bonus Features (All 7 Completed)
1. **Pagination & Filtering:** `GET /api/readings?page=1&limit=20` with date-range (`from`, `to`) and `slot` filters plus UI pagination controls.
2. **Monthly Trend Charts (Recharts):** Line charts on Month-to-Date and Monthly reports with a **Daily average / By meal slot** toggle and honest gap rendering (`connectNulls={false}` — missing days are `null`, never plotted as `0`).
3. **Docker Compose:** Multi-stage `Dockerfile` + `docker-compose.yml` running PostgreSQL 16, Redis 7 (both with healthchecks), and the unified Express + compiled React app on a single port (`http://localhost:4000`).
4. **Frontend Tests:** React Testing Library + Vitest suite verifying all reading form validation rules, valid submissions, server conflict messages, and the Doctor Portal dashboard.
5. **Redis Report Caching & Invalidation (`ioredis`):** Daily, Month-to-Date, and Monthly reports (for both patients and assigned doctor views) are cached in Redis keyed by `(userId, type, date)` with `X-Cache: HIT | MISS | BYPASS` headers. Each user's cache keys are tracked in a per-user Redis Set (`SMEMBERS` + `DEL`, avoiding blocking `KEYS *`) and immediately cleared whenever a reading is created, updated, or deleted. Degrades gracefully to PostgreSQL if Redis is disabled or temporarily unavailable.
6. **BullMQ Daily Reminder Job (`bullmq`):** Dedicated BullMQ queue (`sweety-daily-reminders`) and worker with a configurable cron schedule (`REMINDER_CRON`, default `0 20 * * *` in `APP_TIMEZONE`) that checks every `PATIENT` with fewer than 4 readings for the day, logs a daily reminder, and persists an idempotent audit record in `reminder_logs` (`UNIQUE (user_id, reminder_date)`). Also supports on-demand execution via CLI (`npm run job:reminders`) and the Doctor Portal (with clean inline fallback when Redis is disabled locally).
7. **Doctor Role & Assigned Patient Reports:** Role-based access control (`users.role IN ('PATIENT', 'DOCTOR')` + `doctor_patients` assignment table). Public sign-up always creates `PATIENT` accounts; `DOCTOR` accounts authenticate into a dedicated read-only **Doctor Portal** (`/doctor`) showing assigned patients' adherence, reminder logs, and full Daily / Month-to-Date / Previous-Month reports (`403 PATIENT_NOT_ASSIGNED` for any unassigned patient).

---

## Architecture & Tech Stack

Sweety uses a **feature-based modular monolith** (`server/src/modules/{auth,readings,reports,reminders,doctor}` + `server/src/jobs/` + `client/src/features/{auth,readings,reports,doctor}`):

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite, Tailwind CSS v4, React Router, TanStack Query, Zod, Recharts |
| Backend | Node.js 22 (ESM), Express 5, Zod, `bcrypt`, `express-session`, `connect-pg-simple`, `helmet`, `express-rate-limit` |
| Database | PostgreSQL 16 + `pg` (`node-postgres`, parameterized SQL, `DATE` OID 1082 string parser) |
| Cache & Queue | Redis 7 + `ioredis` (report caching) + `bullmq` (scheduled daily reminder worker) |
| Testing | Vitest, Supertest (against isolated `sweety_test` DB), React Testing Library (`jsdom`) |
| Containers | Docker & Docker Compose |

---

## Quick Start with Docker Compose

```bash
docker compose up --build
```

This starts PostgreSQL 16 and Redis 7, runs migrations, seeds the demo patient and doctor accounts automatically (`SEED_ON_BOOT=true`), starts the BullMQ daily reminder worker (`ENABLE_REMINDER_WORKER=true`), and serves Sweety at **http://localhost:4000**.

> **Note for production deployments:** The defaults in `docker-compose.yml` (`POSTGRES_PASSWORD`, `SESSION_SECRET`, and `COOKIE_SECURE=false`) are for local HTTP evaluation only. Override them with strong secrets and `COOKIE_SECURE=true` behind HTTPS in production.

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

Key environment variables (see `.env.example` for defaults):
- `PORT` — API port (default `4000`)
- `APP_TIMEZONE` — IANA timezone used for calendar "today" validation and reminder cron (default `Asia/Kolkata`)
- `DATABASE_URL` — PostgreSQL connection string for development
- `TEST_DATABASE_URL` — Dedicated PostgreSQL database for automated tests (`sweety_test`)
- `SESSION_SECRET` — Session signing secret (at least 16 characters; use 32+ random characters in production)
- `COOKIE_SECURE` — Set `true` behind HTTPS in production, `false` for local HTTP
- `CLIENT_ORIGIN` — Allowed browser origin in dev (default `http://localhost:5173`)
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

Or run each separately:
```bash
npm run dev:server
npm run dev:client
```

### 5. Run automated tests
```bash
# Run all server + client tests
npm test

# Or run individually
npm run test:server
npm run test:client
```

---

## API Summary

All API routes live under `/api` and return a consistent error envelope `{ error: { code, message, fieldErrors? } }`.

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Health check (`SELECT 1` + Redis status: `connected` / `disabled` / `unavailable`) |
| `POST` | `/api/auth/register` | Create `PATIENT` account & start session |
| `POST` | `/api/auth/login` | Authenticate (`PATIENT` or `DOCTOR`) & start session |
| `POST` | `/api/auth/logout` | Destroy session & clear cookie |
| `GET` | `/api/auth/me` | Return authenticated user including `role` |
| `POST` | `/api/readings` | Create reading (enforces all 5 rules & invalidates user report cache) |
| `GET` | `/api/readings` | Paginated & filtered list (`?page=1&limit=20&from=&to=&slot=`) |
| `GET` | `/api/readings/:id` | Get owned reading (`404` if not owned) |
| `PATCH` | `/api/readings/:id` | Edit date, slot, or value (invalidates user report cache) |
| `DELETE` | `/api/readings/:id` | Permanently delete owned reading (invalidates user report cache) |
| `GET` | `/api/reports/daily?date=YYYY-MM-DD` | Daily stats + readings list (Redis-cached, `X-Cache` header) |
| `GET` | `/api/reports/month-to-date?date=YYYY-MM-DD` | 1st of month through selected date + `dailySeries` (Redis-cached) |
| `GET` | `/api/reports/monthly?date=YYYY-MM-DD` | Entire previous calendar month + `dailySeries` (Redis-cached) |
| `GET` | `/api/reminders` | Recent daily reminder logs for the authenticated patient |
| `GET` | `/api/doctor/patients` | `DOCTOR` only: assigned patient roster + cohort summary |
| `GET` | `/api/doctor/patients/:patientId/reports/daily` | `DOCTOR` only: assigned patient daily report (`403` if unassigned) |
| `GET` | `/api/doctor/patients/:patientId/reports/month-to-date` | `DOCTOR` only: assigned patient month-to-date report |
| `GET` | `/api/doctor/patients/:patientId/reports/monthly` | `DOCTOR` only: assigned patient previous-month report |
| `GET` | `/api/doctor/reminders` | `DOCTOR` only: recent reminder logs for assigned patients |
| `POST` | `/api/doctor/reminders/run` | `DOCTOR` only: enqueue (BullMQ) or run daily reminder check |

---

## Notes — Assumptions & Future Improvements

### Assumptions
1. **Database choice:** Although the assignment title mentions "MERN + PostgreSQL", PostgreSQL is the explicitly required database and is used as the primary datastore (for users, readings, doctor-patient assignments, reminder logs, and server-side sessions), alongside Redis for report caching and BullMQ job queues.
2. **Calendar timezone:** Future-date validation and scheduled daily reminder runs use `APP_TIMEZONE` (default `Asia/Kolkata`) via `Intl.DateTimeFormat('en-CA')` so local development machines and UTC Docker containers agree deterministically on "today".
3. **PostgreSQL `DATE` fidelity:** `pg.types.setTypeParser(1082, (val) => val)` keeps `DATE` columns as exact `YYYY-MM-DD` strings, preventing JS `Date` timezone off-by-one shifts.
4. **Report statistics:** Averages are arithmetic means across all recorded readings in the period (rounded to 1 decimal); missing days/slots are excluded rather than counted as `0`. Empty periods return `count: 0` with `null` statistics and a friendly UI empty state.
5. **Monthly report definition:** Strictly covers the entire previous calendar month relative to the selected reference date (e.g., selecting `15 Oct 2026` reports `1 Sep 2026 – 30 Sep 2026`; selecting `10 Jan 2026` reports `1 Dec 2025 – 31 Dec 2025`).
6. **Daily limit vs. duplicate slot:** When a user already has 4 readings on a given date, attempting to add a 5th returns `"You can add only 4 readings per day."` (`409`), while editing an existing reading's value on that 4/4 day remains permitted.
7. **Doctor account provisioning:** Public sign-up (`/api/auth/register`) always creates `PATIENT` accounts so users cannot self-elevate to `DOCTOR`. Doctor accounts and patient assignments are managed via database seed/admin provisioning.
8. **Optional Redis in local dev:** Redis is wired in Docker Compose (`redis:7-alpine`), and local runs without `REDIS_URL` degrade cleanly (bypassing report cache and running on-demand reminder checks inline) so developers can run and test without a local Redis daemon.
9. **Deletion:** Hard delete after explicit UI confirmation.

### What I Would Improve With More Time
- **Clinical export & target ranges:** Export monthly logs to CSV/PDF for clinic visits and allow customizable fasting/post-meal target bands on trend charts.
- **Patient-initiated doctor invitations:** Add an invite/consent flow so patients can grant and revoke doctor access directly from the UI with a full access audit trail.
- **Email/push reminder channels:** Extend the BullMQ daily reminder processor to dispatch real email/SMS/push notifications in addition to persisting `reminder_logs`.
- **Observability:** Add structured JSON request logging, BullMQ dead-letter monitoring, and cache hit-rate metrics.
