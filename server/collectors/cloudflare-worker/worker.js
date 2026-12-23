// This is the one that actually delivers "every bit of real traffic, in real
// time" for a site that already sits behind Cloudflare (the site this collector
// is built for does). Deployed as a Worker route on the site's
// zone, it sees every real request before it reaches the origin, mirrors a
// summary of it to the SOCDesk manager, and then passes the request through
// unchanged. Requires the SITE OWNER to add this Worker to their Cloudflare
// account/zone — it is not something that can be deployed without that
// access being granted.
//
// Deploy with wrangler (needs a Cloudflare account with access to the zone):
//   npx wrangler deploy
// and attach it to a route covering the site, e.g. your-site.example.com/*
//
// Config (wrangler.toml) should set MANAGER_URL and INGEST_TOKEN as vars/secrets.

export default {
  async fetch(request, env, ctx) {
    const start = Date.now();
    const response = await fetch(request);

    ctx.waitUntil(reportEvent(request, response, Date.now() - start, env));

    return response;
  },
};

async function reportEvent(request, response, latencyMs, env) {
  try {
    const url = new URL(request.url);
    const managerUrl = env.MANAGER_URL; // e.g. https://your-socdesk-manager.example.com
    if (!managerUrl) return;

    await fetch(`${managerUrl}/api/events/ingest`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(env.INGEST_TOKEN ? { 'x-ingest-token': env.INGEST_TOKEN } : {}),
      },
      body: JSON.stringify({
        source: 'cf-worker',
        ts: new Date().toISOString(),
        ip: request.headers.get('cf-connecting-ip') || '',
        method: request.method,
        path: url.pathname + url.search,
        status: response.status,
        userAgent: request.headers.get('user-agent') || '',
        latencyMs,
        referer: request.headers.get('referer') || null,
        raw: {
          country: request.cf ? request.cf.country : null,
          asn: request.cf ? request.cf.asn : null,
        },
      }),
    });
  } catch {
    // Never let logging failures affect the real response to the real visitor.
  }
}
