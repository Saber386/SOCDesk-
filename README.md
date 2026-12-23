# SOCDesk

A small SIEM: it collects real web traffic and host activity, stores them, runs a rule engine over them in real time, and shows everything on a live dashboard. Two kinds of sources feed the same manager: web collectors (traffic to a site) and the device agent (activity on the machine it runs on).

**Status:** working first version. Manager (ingest API + rule engine + dashboard) is live and tested end to end against a real site and against this machine's own process/network/auth/file activity. No authentication/incident-assignment layer yet — see **Roadmap** below for what's next.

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
| `collectors/synthetic-monitor.js` | Real responses from real requests *we* make to the site on a timer (uptime + lightweight security checks) | Nothing — works against any public site right now |
| `collectors/http-proxy-agent.js` | Every real request, in real time, if traffic is routed through it | Control over hosting/origin routing |
| `collectors/cloudflare-worker/` | Every real request, in real time, at Cloudflare's edge (the site already sits behind Cloudflare) | The site owner attaching this Worker to their zone |

Right now, against the site I'm currently monitoring, only the first collector is actually running — I don't control that site's hosting or Cloudflare zone. The other two are built and documented so they're ready to go the moment that access is granted; that's the honest path to "logs everything happening on the site in real time."

### Device agent — monitoring the machine itself

`collectors/device-agent/` is a separate set of watchers for host activity, not web traffic. Same manager, same dashboard, same rule-engine pattern — just a different kind of event (`source: 'device-*'`).

| Watcher | What it sees | Needs |
| --- | --- | --- |
| `process-watch.js` | New processes as they start (command, pid, uid), via `/proc` polling | Nothing for your own processes; root to see other users' |
| `network-watch.js` | New TCP/UDP connections, via `ss -tunap` polling | Nothing for addresses/ports; root for the owning process name/pid |
| `auth-watch.js` | SSH logins and `sudo` usage | Reads the systemd journal (`journalctl -f`) if there's no classic `/var/log/auth.log` — works without root either way |
| `fim-watch.js` | Hash/permission changes to a watched file list (`/etc/passwd`, `/etc/shadow`, `~/.ssh/authorized_keys`, etc.) | Read access to whatever's in `DEVICE_FIM_PATHS` |

Run as root (`sudo npm run device-agent`) for full visibility — process ownership across users, process-attributed network connections. Without root it still works, just scoped to your own activity.

## Rules currently detecting things

**Web traffic**
- Sensitive/well-known path probes (`/.env`, `/.git/`, `/wp-config.php`, etc.)
- Known scanner user agents (sqlmap, nikto, nuclei, nmap, ...)
- SQLi / XSS / path-traversal-looking patterns in the request path
- Unusual HTTP methods (TRACE, CONNECT, PUT, DELETE)
- A burst of 4xx/5xx responses from one IP within 60 seconds (scanning/brute-force heuristic)

**Device activity**
- Process executed from `/tmp`, `/dev/shm`, or `/var/tmp`
- Command looks like a reverse shell (`nc -e`, `/dev/tcp/`, `bash -i >&`, etc.)
- Connection involving a commonly-abused port (4444, 1337, 31337, ...)
- A burst of failed logins from one source within 60 seconds
- `sudo` usage (logged as a low-severity alert, for visibility not alarm)
- Any change to a watched sensitive file (high severity) or other watched file (low severity)

See `server/src/rules.js` — it's deliberately short and easy to add to.

## Running it

```bash
cd server
npm install
cp .env.example .env     # edit TARGET_URL etc.
npm start                # manager + dashboard on http://localhost:4000
npm run monitor          # in another terminal: starts polling TARGET_URL
npm run device-agent     # in another terminal: starts host monitoring (sudo for full visibility)
```

Open `http://localhost:4000` for the dashboard. The live feed has an all/web/device filter.

## Roadmap

- Auth (login, roles) so this isn't wide open once it's deployed anywhere real
- Incident view: turn an alert into a trackable incident with notes/assignment, not just open/resolved
- MITRE ATT&CK tagging per alert rule
- Postgres instead of SQLite if/when this needs to run multi-instance
