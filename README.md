# IT Control System

Full-stack IT asset, network and maintenance management system: React + Vite + Tailwind + React Three Fiber (3D campus / office views), Node/Express REST API (JWT + role-based access), PostgreSQL.

## What is inside
| Area | Where |
|---|---|
| Frontend (React) | `client/` |
| REST API (Express, Vercel serverless) | `api/index.js`, `api/_lib/` |
| Database schema | `db/schema.sql` |
| Setup + demo data | `scripts/setup-db.js` |
| On-site monitoring agent (real ping) | `agent/monitor.js` |
| Tests | `tests/api.test.js` (API, 50 checks), `tests/e2e.cjs` (browser) |

Pages: Dashboard, Floor Plan (3D campus → building → floor/department rooms), Departments, Department Floorplan (3D office with desks, staff, devices), Devices, Maintenance, Network (topology, IP/DHCP/DNS/MAC/VLAN records, charts), Operations, Notifications, Logs, Computer Services, User Management, Login Control, Admin Dashboard.

## 1. Database (Supabase, free tier works)
1. Create a project at supabase.com → **Project Settings → Database → Connection string → Transaction pooler (port 6543)**. Copy it.
2. Locally: `cp .env.example .env`, fill in `DATABASE_URL`, `JWT_SECRET` (`openssl rand -hex 32`), `ADMIN_PASSWORD`, `AGENT_KEY`.
3. `npm install && npm run setup-db`
   - creates all tables, the first **Super Admin** (`ADMIN_USERNAME` / `ADMIN_PASSWORD`) and, if `SEED_DEMO=true`, demo departments/devices/users (password `Demo@12345`: `it.staff`, `sysadmin`, `mgr.accounting`, `staff.user`). Set `SEED_DEMO=false` for a clean production database.
   - Any Postgres works (Neon, Railway, RDS…). For local Postgres without SSL set `DB_SSL=false`.

## 2. Deploy on Vercel
1. Push this folder to a GitHub repo (the `.env` file is git-ignored).
2. vercel.com → **Add New → Project** → import the repo. Leave the root directory as `/`; `vercel.json` already sets the build command and output folder.
3. **Settings → Environment Variables**: `DATABASE_URL`, `JWT_SECRET`, `AGENT_KEY`, and optionally `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `CRON_SECRET`.
4. Deploy, open the URL and sign in with the Super Admin.

(CLI alternative: `npm i -g vercel && vercel --prod`, then add the env vars.)

## 3. Real network monitoring
A cloud server cannot ping private LAN addresses, and this app **does not invent live status**. Run the agent on a machine inside your network:
```
SERVER_URL=https://your-app.vercel.app AGENT_KEY=<same value> node agent/monitor.js
```
It reads all device IPs, pings them, and reports. A device is marked offline after 2 consecutive failures (alert + Telegram message), and back online on the first success. Demo-data statuses are static until an agent runs.

## 4. Local development
```
npm run dev:api        # API on :3001
cd client && npm install && npm run dev   # UI on :5173 (proxies /api)
node tests/api.test.js # needs demo data + AGENT_KEY=test-agent-key + admin pw Admin@12345
```

## Roles
| Role | Access |
|---|---|
| Super Admin | everything incl. backup/restore, can create any role |
| Administrator | all modules, users/roles below their level, buildings/departments, settings |
| IT Staff | devices, network, maintenance, notifications, logs, services |
| Department Manager | read own department's devices/requests, edit own department description, submit requests |
| Normal User | read own department's devices, submit maintenance requests |
Permissions are enforced in the API (`api/_lib/auth.js`, `api/_lib/resources.js`), not only by hiding buttons. Accounts lock for 15 minutes after 5 failed logins. Every create/update/delete is audit-logged with old/new values (including date corrections).

## API summary
All routes are under `/api`, JSON, `Authorization: Bearer <token>`.
- `POST /auth/login`, `GET /auth/me`, `POST /auth/logout`, `POST /auth/change-password`
- CRUD (`GET /x`, `GET /x/:id`, `POST /x`, `PUT /x/:id`, `DELETE /x/:id`, `GET /x/export.csv`) for: `buildings`, `departments`, `employees`, `devices`, `maintenance`, `notifications`, `network-records`, `services`. List params: `q`, `limit`, `offset`, plus filters (`category`, `department_id`, `status`, `priority`, `type`, `severity`, `is_read`, `kind`…).
- `GET /dashboard`, `GET /network/overview`, `GET /activity`
- `GET/POST/PUT/DELETE /users`, `POST /users/:id/reset-password`, `POST /users/:id/unlock`, `GET /login-control`
- `GET /logs` (+ `/logs/export.csv`; filters `q, action, entity, from, to`)
- `POST /files` (base64, ≤3 MB), `GET /files/:id`
- `GET /settings`, `PUT /settings/:key`
- `POST /operations/bulk-status|bulk-delete|broadcast`, `POST /notifications-actions/read-all|delete-read`
- `GET /admin/backup`, `POST /admin/restore` (Super Admin)
- Agent (header `x-agent-key`): `GET /agent/targets`, `POST /agent/report`
- Cron: `GET /cron/offline-check` (warranty-expiry reminders; scheduled daily in `vercel.json`)

## Notes / limits
- Dates are stored as UTC and displayed in Asia/Phnom_Penh (UTC+7).
- Uploaded maintenance documents are stored in Postgres (≤3 MB each, Vercel body limit); backups exclude file contents.
- Barcode label printing and Telegram *commands* seen in the reference videos are not implemented; Telegram *alerts* are.

## Google sign-in and Admin Dashboard access

* Only e-mails on the allow-list can open **Admin Dashboard, User Management and Login Control**. `Seangheng2006@gmail.com` is the primary entry (set by `setup-db` / the SQL files) and cannot be removed.
* The primary admin adds more e-mails in **Admin Dashboard > Admin access**. When one of those people first signs in with Google, an Administrator account is created for them automatically.
* Other users can sign in with Google only if a user account already has their e-mail; they never get admin pages.
* Existing database? Run `upgrade-existing-db.sql` (SQL Editor) or `npm run setup-db` once.

### Create the Google Client ID (free, ~5 minutes)
1. https://console.cloud.google.com > create/select a project > **APIs & Services > OAuth consent screen** (External, fill app name + your e-mail, Publish app).
2. **Credentials > Create credentials > OAuth client ID > Web application**.
3. **Authorized JavaScript origins**: add `https://YOUR-APP.vercel.app` (and `http://localhost:5173` for local dev). No redirect URI is needed.
4. Copy the Client ID into `GOOGLE_CLIENT_ID` (local `.env` and Vercel > Settings > Environment Variables), then redeploy.
