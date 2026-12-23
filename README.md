# SOCDesk

A small SIEM: it collects real web traffic/security events from a site, stores them, runs a rule engine over them in real time, and shows everything on a live dashboard.

**Status:** working first version. Manager (ingest API + rule engine + dashboard) is live and tested end to end against a real site. No authentication/incident-assignment layer yet — see **Roadmap** below for what's next.

Built the same way as my [Wazuh SIEM lab](https://github.com/Saber386/SIEM_Lab_with_Wazuh), but for a public website instead of endpoints: a central manager that ingests events from agents/collectors, detects things with rules, and visualizes it live.

## How it's put together

```
 collector (one of three, pick what you have access to)
        |
        |  POST /api/events/ingest
        v
   manager (server/)  --  Express + SQLite
        |-- rule engine runs on every event, raises alerts
        |-- REST API for the dashboard (events, alerts, stats)
        |-- WebSocket pushes new events/alerts live
        v
   dashboard (server/public/index.html)  --  live feed, traffic chart, alerts panel
```

### The three collectors, and when to use which

| Collector | What it sees | Needs |
| --- | --- | --- |
| `collectors/synthetic-monitor.js` | Real responses from real requests *we* make to the site on a timer (uptime + lightweight security checks) | Nothing \u2014 works against any public site right now |
| `collectors/http-proxy-agent.js` | Every real request, in real time, if traffic is routed through it | Control over hosting/origin routing |
| `collectors/cloudflare-worker/` | Every real request, in real time, at Cloudflare's edge (the site already sits behind Cloudflare) | The site owner attaching this Worker to their zone |

Right now, against the site I'm currently monitoring, only the first collector is actually running \u2014 I don't control that site's hosting or Cloudflare zone. The other two are built and documented so they're ready to go the moment that access is granted; that's the honest path to "logs everything happening on the site in real time."

## Rules currently detecting things

- Sensitive/well-known path probes (`/.env`, `/.git/`, `/wp-config.php`, etc.)
- Known scanner user agents (sqlmap, nikto, nuclei, nmap, ...)
- SQLi / XSS / path-traversal-looking patterns in the request path
- Unusual HTTP methods (TRACE, CONNECT, PUT, DELETE)
- A burst of 4xx/5xx responses from one IP within 60 seconds (scanning/brute-force heuristic)

See `server/src/rules.js` \u2014 it's deliberately short and easy to add to.

## Running it

```bash
cd server
npm install
cp .env.example .env     # edit TARGET_URL etc.
npm start                # manager + dashboard on http://localhost:4000
npm run monitor          # in another terminal: starts polling TARGET_URL
```

Open `http://localhost:4000` for the dashboard.

## Roadmap

- Auth (login, roles) so this isn't wide open once it's deployed anywhere real
- Incident view: turn an alert into a trackable incident with notes/assignment, not just open/resolved
- MITRE ATT&CK tagging per alert rule
- Postgres instead of SQLite if/when this needs to run multi-instance
