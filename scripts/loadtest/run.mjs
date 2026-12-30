#!/usr/bin/env node
/**
 * Zero-dependency Node.js Load Runner for SaveSlot
 *
 * Usage:
 *   node scripts/loadtest/run.mjs --url=http://127.0.0.1:3000 --scenario=public
 *   node scripts/loadtest/run.mjs --url=http://127.0.0.1:3000 --scenario=all --steps=1,5,10,20,40 --duration=15
 *
 * For authenticated scenarios (desks, heavy, all), pass a load-test password or
 * set LOADTEST_PASSWORD (defaults to loadtest123). Logins happen ONCE per role
 * before ramping so /api/auth/login rate limits are not triggered.
 */

const DEFAULTS = {
  url: "http://127.0.0.1:3000",
  scenario: "public",
  scale: "small",
  steps: [1, 5, 10, 20, 40],
  durationSec: 15,
  timeoutMs: 12000,
  password: process.env.LOADTEST_PASSWORD || "loadtest123",
  stopOnDegrade: true,
};

function getRoleEmails(scaleName) {
  const totals = { small: 200, medium: 400, large: 600 };
  const total = totals[scaleName] || totals.small;
  const remaining = total - 4;
  const hodCount = Math.floor(remaining * 0.25);
  const staffCount = Math.floor(remaining * 0.16);
  const ficCount = Math.floor(remaining * 0.2);
  const pad = (num) => String(num).padStart(4, "0");
  const hodIdx = 5;
  const ficIdx = 5 + hodCount + staffCount;
  const leadIdx = ficIdx + ficCount;
  return {
    principal: "lt.principal.0001@loadtest.save-slot.internal",
    hod: `lt.hod.${pad(hodIdx)}@loadtest.save-slot.internal`,
    fic: `lt.fic.${pad(ficIdx)}@loadtest.save-slot.internal`,
    lead: `lt.lead.${pad(leadIdx)}@loadtest.save-slot.internal`,
  };
}

function parseArgs(argv) {
  const opts = { ...DEFAULTS };
  for (const raw of argv) {
    if (raw.startsWith("--url=")) opts.url = raw.slice(6).replace(/\/+$/, "");
    else if (raw.startsWith("--scenario=")) opts.scenario = raw.slice(11).toLowerCase();
    else if (raw.startsWith("--scale=")) opts.scale = raw.slice(8).toLowerCase();
    else if (raw.startsWith("--steps=")) {
      opts.steps = raw
        .slice(8)
        .split(",")
        .map((n) => parseInt(n.trim(), 10))
        .filter((n) => Number.isFinite(n) && n > 0);
    } else if (raw.startsWith("--duration=")) {
      opts.durationSec = Math.max(3, parseInt(raw.slice(11), 10) || 15);
    } else if (raw.startsWith("--timeout=")) {
      opts.timeoutMs = Math.max(1000, parseInt(raw.slice(10), 10) || 12000);
    } else if (raw.startsWith("--password=")) {
      opts.password = raw.slice(11);
    } else if (raw === "--no-stop") {
      opts.stopOnDegrade = false;
    }
  }
  return opts;
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Math.round(sorted[idx]);
}

function extractSetCookieHeader(res) {
  const cookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  if (cookies.length === 0) {
    const single = res.headers.get("set-cookie");
    if (single) return single.split(";")[0];
    return "";
  }
  return cookies.map((c) => c.split(";")[0]).join("; ");
}

async function loginOnce(baseUrl, email, password) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Login failed for ${email} (${res.status}): ${txt.slice(0, 140)}`);
  }
  return extractSetCookieHeader(res);
}

async function discoverContext(baseUrl, cookies) {
  const ctx = {
    venueId: null,
    sampleDateStart: new Date(Date.now() + 2 * 24 * 3600 * 1000).toISOString(),
    sampleDateEnd: new Date(Date.now() + 2 * 24 * 3600 * 1000 + 3 * 3600 * 1000).toISOString(),
  };

  try {
    const res = await fetch(`${baseUrl}/api/venues`, {
      headers: cookies.principal ? { Cookie: cookies.principal } : {},
    });
    if (res.ok) {
      const data = await res.json();
      const list = Array.isArray(data) ? data : data.venues || [];
      const ltVenue = list.find((v) => String(v.name || "").startsWith("[LT]")) || list[0];
      if (ltVenue?.id) ctx.venueId = ltVenue.id;
    }
  } catch {}
  return ctx;
}

function buildRequests(scenario, cookies, ctx) {
  const publicReqs = [
    { name: "GET /api/events", method: "GET", path: "/api/events" },
    { name: "GET /api/events?category=Tech", method: "GET", path: "/api/events?category=Tech&limit=100" },
    { name: "GET /api/events?search=Summit", method: "GET", path: "/api/events?search=Summit&limit=50" },
    { name: "GET /api/events/feed.ics", method: "GET", path: "/api/events/feed.ics" },
    { name: "GET /api/health", method: "GET", path: "/api/health" },
  ];

  const deskReqs = [];
  if (cookies.principal) {
    deskReqs.push({
      name: "GET /api/principal/queue",
      method: "GET",
      path: "/api/principal/queue",
      cookie: cookies.principal,
    });
    deskReqs.push({
      name: "GET /api/notifications (principal)",
      method: "GET",
      path: "/api/notifications",
      cookie: cookies.principal,
    });
  }
  if (cookies.hod) {
    deskReqs.push({
      name: "GET /api/hod/queue",
      method: "GET",
      path: "/api/hod/queue",
      cookie: cookies.hod,
    });
  }
  if (cookies.fic) {
    deskReqs.push({
      name: "GET /api/fic/queue",
      method: "GET",
      path: "/api/fic/queue",
      cookie: cookies.fic,
    });
  }
  if (cookies.lead) {
    deskReqs.push({
      name: "GET /api/workspace/events",
      method: "GET",
      path: "/api/workspace/events",
      cookie: cookies.lead,
    });
  }

  const heavyReqs = [];
  if (cookies.principal) {
    heavyReqs.push({
      name: "GET /api/reports/summary",
      method: "GET",
      path: "/api/reports/summary",
      cookie: cookies.principal,
    });
    heavyReqs.push({
      name: "GET /api/reports/summary?format=csv",
      method: "GET",
      path: "/api/reports/summary?format=csv",
      cookie: cookies.principal,
    });
  }
  if (cookies.lead && ctx.venueId) {
    heavyReqs.push({
      name: "POST /api/conflicts/check",
      method: "POST",
      path: "/api/conflicts/check",
      cookie: cookies.lead,
      body: JSON.stringify({
        venueId: ctx.venueId,
        startTime: ctx.sampleDateStart,
        endTime: ctx.sampleDateEnd,
        category: "Tech",
        targetAudience: ["All Students"],
      }),
    });
  }

  if (scenario === "public") return publicReqs;
  if (scenario === "desks") return deskReqs;
  if (scenario === "heavy") return heavyReqs;
  if (scenario === "all") return [...publicReqs, ...deskReqs, ...heavyReqs];
  throw new Error(`Unknown --scenario="${scenario}". Use: public, desks, heavy, all`);
}

async function runStep(baseUrl, requests, concurrency, durationSec, timeoutMs) {
  const deadline = Date.now() + durationSec * 1000;
  const latencies = [];
  const statusCounts = new Map();
  let total = 0;
  let errors = 0;
  let cursor = 0;

  async function worker() {
    while (Date.now() < deadline) {
      const req = requests[cursor++ % requests.length];
      const headers = {};
      if (req.cookie) headers.Cookie = req.cookie;
      if (req.body) headers["Content-Type"] = "application/json";

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const t0 = performance.now();
      try {
        const res = await fetch(`${baseUrl}${req.path}`, {
          method: req.method,
          headers,
          body: req.body,
          signal: controller.signal,
        });
        await res.arrayBuffer();
        const dt = performance.now() - t0;
        latencies.push(dt);
        total++;
        const code = String(res.status);
        statusCounts.set(code, (statusCounts.get(code) || 0) + 1);
        if (res.status >= 400) errors++;
      } catch (err) {
        const dt = performance.now() - t0;
        latencies.push(dt);
        total++;
        errors++;
        const key = err?.name === "AbortError" ? "TIMEOUT" : "NET_ERR";
        statusCounts.set(key, (statusCounts.get(key) || 0) + 1);
      } finally {
        clearTimeout(timer);
      }
    }
  }

  const startedAt = Date.now();
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const elapsedSec = Math.max(0.001, (Date.now() - startedAt) / 1000);

  latencies.sort((a, b) => a - b);
  const statusSummary = [...statusCounts.entries()]
    .map(([k, v]) => `${k}:${v}`)
    .join(" ");

  return {
    concurrency,
    total,
    rps: +(total / elapsedSec).toFixed(1),
    errPct: total > 0 ? +((errors / total) * 100).toFixed(1) : 0,
    p50: percentile(latencies, 50),
    p95: percentile(latencies, 95),
    p99: percentile(latencies, 99),
    statusSummary,
  };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  console.log(`SaveSlot Load Test`);
  console.log(`  URL:      ${opts.url}`);
  console.log(`  Scenario: ${opts.scenario}`);
  console.log(`  Steps:    ${opts.steps.join(", ")} VUs (${opts.durationSec}s each)`);

  // Authenticate once per role if scenario needs cookies
  const cookies = {};
  if (["desks", "heavy", "all"].includes(opts.scenario)) {
    console.log(`\nAuthenticating load-test role sessions (scale=${opts.scale}, once each)...`);
    const roleEmails = getRoleEmails(opts.scale);
    for (const [role, email] of Object.entries(roleEmails)) {
      cookies[role] = await loginOnce(opts.url, email, opts.password);
      console.log(`  ✓ logged in as ${role} (${email})`);
    }
  }

  const ctx = await discoverContext(opts.url, cookies);
  const requests = buildRequests(opts.scenario, cookies, ctx);
  if (requests.length === 0) {
    throw new Error("No executable requests for this scenario (check logins / seeded users).");
  }

  console.log(`\nRunning ${requests.length} endpoint(s) per cycle:\n`);
  console.log("VUs |   Reqs |    RPS |  Err% |   p50ms |   p95ms |   p99ms | Statuses");
  console.log("----+--------+--------+-------+---------+---------+---------+---------");

  for (const vu of opts.steps) {
    const r = await runStep(opts.url, requests, vu, opts.durationSec, opts.timeoutMs);
    console.log(
      `${String(r.concurrency).padStart(3)} | ${String(r.total).padStart(6)} | ${String(r.rps).padStart(6)} | ${String(r.errPct).padStart(5)} | ${String(r.p50).padStart(7)} | ${String(r.p95).padStart(7)} | ${String(r.p99).padStart(7)} | ${r.statusSummary}`
    );
    if (opts.stopOnDegrade && (r.errPct >= 10 || r.p95 >= 8000)) {
      console.log(`\nStopped ramp early at ${vu} VUs (errPct=${r.errPct}%, p95=${r.p95}ms).`);
      break;
    }
  }
}

main().catch((err) => {
  console.error("\nLoad runner error:", err.message || err);
  process.exit(1);
});
