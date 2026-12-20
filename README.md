# Sweety — Blood Glucose Tracker

Sweety is a full-stack personal blood glucose monitoring web application built with **Node.js, Express, PostgreSQL, and React**. Users can register and sign in securely, log up to 4 meal-slotted blood glucose readings per day (`mg/dl`), manage their history, and inspect Daily, Month-to-Date, and Previous-Month reports with interactive trend charts.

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

### Implemented Bonus Features
- **Pagination & Filtering:** `GET /api/readings?page=1&limit=20` with date-range (`from`, `to`) and `slot` filters plus UI pagination controls.
- **Monthly Trend Charts (Recharts):** Line charts on Month-to-Date and Monthly reports with a **Daily average / By meal slot** toggle and honest gap rendering (`connectNulls={false}` — missing days are `null`, never plotted as `0`).
- **Docker Compose:** Multi-stage `Dockerfile` + `docker-compose.yml` running PostgreSQL 16 (with healthcheck) and the unified Express + compiled React app on a single port (`http://localhost:4000`).
- **Frontend Tests:** React Testing Library + Vitest suite verifying all reading form validation rules, valid submissions, and server conflict messages.

---

## Architecture & Tech Stack

Sweety uses a **feature-based modular monolith** (`server/src/modules/{auth,readings,reports}` + `client/src/features/{auth,readings,reports}`):

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite, Tailwind CSS v4, React Router, TanStack Query, Zod, Recharts |
| Backend | Node.js 22 (ESM), Express 5, Zod, `bcrypt`, `express-session`, `connect-pg-simple`, `helmet`, `express-rate-limit` |
| Database | PostgreSQL 16 + `pg` (`node-postgres`, parameterized SQL, `DATE` OID 1082 string parser) |
| Testing | Vitest, Supertest (against isolated `sweety_test` DB), React Testing Library (`jsdom`) |
| Containers | Docker & Docker Compose |

---

## Quick Start with Docker Compose

```bash
docker compose up --build
```

This starts PostgreSQL 16, runs migrations, seeds both demo accounts automatically (`SEED_ON_BOOT=true`), and serves Sweety at **http://localhost:4000**.

---

## Local Development Setup

### Prerequisites
- Node.js 22+ and npm 10+
- PostgreSQL 16+ running locally

### 1. Clone and install dependencies
```bash
git clone https://github.com/Vallabhkejgir/sweety.git
cd sweety
npm install
npm run install:all
```

### 2. Configure environment variables
Copy `.env.example` to `.env` and update your PostgreSQL credentials if needed:
```bash
cp .env.example .env
```

Key environment variables (see `.env.example` for defaults):
- `PORT` — API port (default `4000`)
- `APP_TIMEZONE` — IANA timezone used for calendar "today" validation (default `Asia/Kolkata`)
- `DATABASE_URL` — PostgreSQL connection string for development
- `TEST_DATABASE_URL` — Dedicated PostgreSQL database for automated tests (`sweety_test`)
- `SESSION_SECRET` — Session signing secret (at least 16 characters; use 32+ random characters in production)
- `COOKIE_SECURE` — Set `true` behind HTTPS in production, `false` for local HTTP
- `CLIENT_ORIGIN` — Allowed browser origin in dev (default `http://localhost:5173`)

### 3. Create databases, run migrations, and seed demo data
Create the two databases in PostgreSQL:
```sql
CREATE DATABASE sweety;
CREATE DATABASE sweety_test;
```

Run migrations and seed demo readings (both commands are idempotent and safe to re-run):
```bash
npm run db:migrate
npm run db:seed
```

### Demo Credentials
The seed script generates realistic readings **relative to today's date** across the entire previous calendar month, month-to-date, and today (leaving 2 open slots today for adding readings):

| Account | Email | Password |
|---|---|---|
| Primary demo user | `demo@sweety.app` | `DemoPass123!` |
| Secondary user (isolation check) | `alex@sweety.app` | `DemoPass123!` |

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
| `GET` | `/api/health` | Health check (`SELECT 1`) |
| `POST` | `/api/auth/register` | Create account & start session |
| `POST` | `/api/auth/login` | Authenticate & start session |
| `POST` | `/api/auth/logout` | Destroy session & clear cookie |
| `GET` | `/api/auth/me` | Return authenticated user |
| `POST` | `/api/readings` | Create reading (enforces all 5 validation rules) |
| `GET` | `/api/readings` | Paginated & filtered list (`?page=1&limit=20&from=&to=&slot=`) |
| `GET` | `/api/readings/:id` | Get owned reading (`404` if not owned) |
| `PATCH` | `/api/readings/:id` | Edit date, slot, or value (with full conflict & limit checks) |
| `DELETE` | `/api/readings/:id` | Permanently delete owned reading |
| `GET` | `/api/reports/daily?date=YYYY-MM-DD` | Daily stats + chronological readings list |
| `GET` | `/api/reports/month-to-date?date=YYYY-MM-DD` | 1st of month through selected date + `dailySeries` |
| `GET` | `/api/reports/monthly?date=YYYY-MM-DD` | Entire previous calendar month + `dailySeries` |

---

## Notes — Assumptions & Future Improvements

### Assumptions
1. **Database choice:** Although the assignment title mentions "MERN + PostgreSQL", PostgreSQL is the explicitly required database and is used exclusively (for users, readings, and server-side sessions).
2. **Calendar timezone:** Future-date validation uses `APP_TIMEZONE` (default `Asia/Kolkata`) via `Intl.DateTimeFormat('en-CA')` so local development machines and UTC Docker containers agree deterministically on "today".
3. **PostgreSQL `DATE` fidelity:** `pg.types.setTypeParser(1082, (val) => val)` keeps `DATE` columns as exact `YYYY-MM-DD` strings, preventing JS `Date` timezone off-by-one shifts.
4. **Report statistics:** Averages are arithmetic means across all recorded readings in the period (rounded to 1 decimal); missing days/slots are excluded rather than counted as `0`. Empty periods return `count: 0` with `null` statistics and a friendly UI empty state.
5. **Monthly report definition:** Strictly covers the entire previous calendar month relative to the selected reference date (e.g., selecting `15 Oct 2026` reports `1 Sep 2026 – 30 Sep 2026`; selecting `10 Jan 2026` reports `1 Dec 2025 – 31 Dec 2025`).
6. **Daily limit vs. duplicate slot:** When a user already has 4 readings on a given date, attempting to add a 5th returns `"You can add only 4 readings per day."` (`409`), while editing an existing reading's value on that 4/4 day remains permitted.
7. **Deletion:** Hard delete after explicit UI confirmation.

### What I Would Improve With More Time
- **Redis report caching:** Cache `/api/reports/*` responses keyed by `(userId, reportType, date)` and invalidate on any reading `POST`/`PATCH`/`DELETE` for that user (unnecessary at current scale since a 31-day window holds at most 124 rows per user, but straightforward to add behind `reports.service.js`).
- **BullMQ daily reminders:** Schedule a nightly background job that queries users with `< 4` readings for the day and logs/dispatches gentle reminder notifications.
- **Doctor role & patient sharing:** Add a `role` column (`patient | doctor`) and a `doctor_patient_assignments` join table so assigned doctors can inspect read-only patient reports with full audit logging.
- **Clinical export & target ranges:** Export monthly logs to CSV/PDF for clinic visits and allow optional customizable fasting/post-meal target bands on charts.
