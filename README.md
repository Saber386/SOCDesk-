# SOCDesk

Security Operations Center incident management platform: create, investigate,
assign, track and resolve cybersecurity incidents.

**Status:** Phase 1 (database foundation) complete. The API and UI are not built
yet. See [PROJECT_STATUS.md](PROJECT_STATUS.md), [ARCHITECTURE.md](ARCHITECTURE.md)
and [docs/API.md](docs/API.md).

Stack: React, Vite, Tailwind CSS (client, planned) · Node.js, Express (server,
planned) · PostgreSQL and Prisma 7 · JWT and bcrypt · Zod.

## Prerequisites

- Node.js **22.18 or newer** (`.nvmrc` says 22)
- PostgreSQL 16, either local or through Docker

## Setup

```bash
cd server
npm install
cp .env.example .env        # then edit .env: set real passwords and a JWT secret
```

**Database, option A: Docker**

```bash
# from the repo root
docker compose --env-file server/.env up -d db
```

**Database, option B: local PostgreSQL.** Create a role and two databases that
match `DATABASE_URL` and `TEST_DATABASE_URL` in `.env`.

```bash
cd server
npm run db:generate         # generate the Prisma client (gitignored)
npm run db:migrate          # apply migrations
npm run db:seed             # Admin from env, demo users, MITRE techniques, demo incidents
npm run verify:phase1       # expect: 28/28 checks passed
```

## Seeded accounts

| Role | Email (default) | Password |
|---|---|---|
| Admin | `admin@socdesk.local` | `SEED_ADMIN_PASSWORD` in `.env` |
| Analyst | `analyst@socdesk.local` (plus two more analysts) | `SEED_ANALYST_PASSWORD` |
| Viewer | `viewer@socdesk.local` | `SEED_VIEWER_PASSWORD` |

Demo accounts and incidents are created only when `SEED_DEMO_DATA=true`
(default outside production). The seed refuses placeholder passwords in
production. Public registration always creates a Viewer.

## Security notes

- Secrets live only in `server/.env` (gitignored). `.env.example` holds placeholders.
- Passwords are hashed with bcrypt (cost 12).
- **Token storage trade-off:** the JWT will be kept in `localStorage` for the MVP
  (8 hour expiry). Any XSS bug could read it. Mitigations are helmet, React's
  default output escaping and the short expiry; httpOnly cookies are the upgrade
  path. Passwords and secrets are never stored in the browser.
