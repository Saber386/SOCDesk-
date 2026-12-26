# SOCDesk

[![CI](https://github.com/Saber386/SOCDesk-/actions/workflows/ci.yml/badge.svg)](https://github.com/Saber386/SOCDesk-/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Incident management for a security operations centre, from failed login to closed case.**

SOCDesk lets analysts record incidents, investigate them together, map them to MITRE ATT&CK and keep an audit trail. An optional collector watches a Linux machine's logs and opens incidents by itself.

- **Automatic detection:** repeated failed SSH or `sudo` attempts become incidents tagged with ATT&CK techniques
- **Enforced access control:** Viewer, Analyst and Admin roles, checked by the API
- **Accountability:** activity history on every incident and a system-wide audit log
- **One command to run:** `docker compose up -d --build`
- **AI assistant:** ask about your incidents in plain English with my second project, [TriageLocal](https://github.com/Saber386/TriageLocal). It runs on your own computer and only reads incidents

[Screenshots](#screenshots) · [Features](#features) · [Quick start](#quick-start-with-docker) · [More of my work](https://github.com/Saber386)

## Screenshots

![Dashboard with incident counts by status, severity and type](docs/screenshots/dashboard.png)

| Incident list | Incident detail |
| --- | --- |
| ![Incident list with filters](docs/screenshots/incidents.png) | ![Incident with ATT&CK technique, comments and activity](docs/screenshots/incident.png) |

![Audit log](docs/screenshots/audit.png)

The screenshots show made-up demo data.

## Features

### Incidents
- Create and edit incidents with severity, type, source, affected asset and source/destination IP
- Track status: Open, Investigating, Contained, Resolved
- Assign incidents to analysts and record remediation notes
- Search by title, asset, IP or `INC-` number, and filter by status, severity, type, assignee or bookmark
- Bookmark the incidents you are following

### Investigation
- Comments visible to everyone, and internal notes visible only to analysts and admins
- Link MITRE ATT&CK Enterprise techniques to an incident
- Activity history on every incident

### Overview and administration
- Dashboard of incidents by status, severity and type, plus those assigned to you or to nobody
- User management: search accounts, change roles, activate or deactivate
- Audit log of sign-ins, incident changes and role changes
- System logs: a live view of the systemd journal of the machine running the API (admins only)

### Accounts and security
- Passwords hashed with bcrypt, sessions with expiring JSON Web Tokens
- Role-based access checked by the API
- Rate limiting, with a stricter limit on failed sign-ins
- Input validation with Zod and security headers with Helmet
- Change your name, job title, department, email or password from your profile

### Laptop collector
| It watches for | Opens an incident after | Severity | ATT&CK |
| --- | --- | --- | --- |
| Failed SSH logins from one address | 5 in 10 minutes | High | T1110 |
| Failed `sudo` passwords by one user, or a user not in sudoers | 3 in 10 minutes | Medium | T1548.003 |

While an incident is unresolved, new attempts are added to it as internal notes.

## Roles

New accounts start as Viewer.

| Action | Viewer | Analyst | Admin |
| --- | --- | --- | --- |
| View the dashboard, incidents and comments, bookmark | Yes | Yes | Yes |
| Create and edit incidents, comment, link techniques, see internal notes | No | Yes | Yes |
| Delete incidents, manage users, audit log, system logs | No | No | Yes |

## Built with

- **Frontend:** React, React Router, Vite
- **API:** Node.js, Express, Prisma, Zod
- **Database:** PostgreSQL
- **Tests:** Vitest and Supertest for the API, `node:test` for the collector

## Quick start with Docker

Works on Linux, Windows and macOS. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/)
(or Docker Engine with Compose), then:

```bash
git clone https://github.com/Saber386/SOCDesk-.git
cd SOCDesk-
docker compose up -d --build
```

Open http://localhost:5000, register, then make yourself admin:

```bash
docker compose exec app npm run admin:bootstrap -- you@example.com
```

Sign out and in again to see the admin pages. Each installation has its own database and secret.

- Stop: `docker compose down` (your data is kept; adding `-v` deletes it)
- Update: `git pull`, then `docker compose up -d --build`
- Port 5000 already in use (common on macOS): start with `SOCDESK_PORT=8080 docker compose up -d`

The System logs page is not available under Docker. The collector is optional and runs directly on a Linux
host, as described below.

## Manual setup (for development)

You need Node.js 22 or newer and PostgreSQL.

### 1. Database and API

Create two empty databases, one for the app and one whose name ends in `_test`. Then create `server/.env`:

```ini
NODE_ENV=development
PORT=5000
DATABASE_URL="postgresql://USER:PASSWORD@127.0.0.1:5432/socdesk?schema=public"
DATABASE_URL_TEST="postgresql://USER:PASSWORD@127.0.0.1:5432/socdesk_test?schema=public"
JWT_SECRET="a long random string"
JWT_EXPIRES_IN="8h"
CLIENT_URL="http://localhost:5173"
```

```bash
cd server
npm install
npm run db:generate
npm run db:deploy
npm run db:seed        # MITRE ATT&CK techniques
npm run dev            # API on http://localhost:5000
```

The API accepts connections from this machine only. Set `HOST` in `server/.env` to change that.

### 2. Frontend

```bash
cd client
npm install
npm run dev            # app on http://localhost:5173
```

### 3. First admin

Register in the app, then run this in `server/`:

```bash
npm run admin:bootstrap -- you@example.com
```

### 4. Collector (optional, Linux with systemd)

Register a separate account for it and make it an Analyst on the Users page. Create `collector/.env`:

```ini
SOCDESK_EMAIL=collector@example.com
SOCDESK_PASSWORD=that account's password
```

```bash
cd collector
npm start
```

Your user needs to be in the `adm` or `systemd-journal` group to read the logs. The same applies to the
System logs page.

## Tests

```bash
cd server && npm test       # wipes the _test database
cd collector && npm test
```

## Project layout

```
client/      React frontend
server/      Express API, Prisma schema and tests
collector/   Log watcher that opens incidents
```

## Limitations

SOCDesk is built to run on your own machine. It has no production deployment setup, and the collector
covers only SSH and `sudo`. Signed-in sessions stay valid until they expire, even after a password change.

## License

[MIT](LICENSE)

## Attribution

Technique data comes from [MITRE ATT&CK](https://attack.mitre.org/). © The MITRE Corporation; see
`server/prisma/data/NOTICE`.
