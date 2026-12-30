#!/usr/bin/env node
/**
 * Per-endpoint latency & payload profiler for SaveSlot.
 * Usage: node scripts/loadtest/profile.mjs --url=http://127.0.0.1:3000 --runs=10
 */

const urlArg = process.argv.find((a) => a.startsWith("--url="));
const runsArg = process.argv.find((a) => a.startsWith("--runs="));
const scaleArg = process.argv.find((a) => a.startsWith("--scale="));
const base = (urlArg ? urlArg.slice(6) : "http://127.0.0.1:3000").replace(/\/+$/, "");
const n = Math.max(1, parseInt(runsArg ? runsArg.slice(7) : "10", 10) || 10);
const scale = (scaleArg ? scaleArg.slice(8) : "small").toLowerCase();
const pw = process.env.LOADTEST_PASSWORD || "loadtest123";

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
    principal: `lt.principal.0001@loadtest.save-slot.internal`,
    hod: `lt.hod.${pad(hodIdx)}@loadtest.save-slot.internal`,
    fic: `lt.fic.${pad(ficIdx)}@loadtest.save-slot.internal`,
    lead: `lt.lead.${pad(leadIdx)}@loadtest.save-slot.internal`,
  };
}

async function login(email) {
  const r = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: pw }),
  });
  if (!r.ok) throw new Error(`Login failed for ${email}: ${r.status}`);
  const c = typeof r.headers.getSetCookie === "function" ? r.headers.getSetCookie() : [];
  return c.map((x) => x.split(";")[0]).join("; ");
}

async function bench(label, path, opts = {}) {
  await fetch(`${base}${path}`, opts).then((r) => r.arrayBuffer()).catch(() => {});
  const times = [];
  let status = 0;
  let bytes = 0;
  for (let i = 0; i < n; i++) {
    const t0 = performance.now();
    const r = await fetch(`${base}${path}`, opts);
    const buf = await r.arrayBuffer();
    times.push(performance.now() - t0);
    status = r.status;
    bytes = buf.byteLength;
  }
  times.sort((a, b) => a - b);
  const p50 = Math.round(times[Math.floor(n * 0.5)]);
  const p95 = Math.round(times[Math.min(n - 1, Math.ceil(n * 0.95) - 1)]);
  console.log(
    `${label.padEnd(36)} | ${status} | ${(bytes / 1024).toFixed(1).padStart(7)} KB | p50=${String(p50).padStart(4)}ms | p95=${String(p95).padStart(4)}ms`
  );
}

async function main() {
  const roleEmails = getRoleEmails(scale);
  const p = await login(roleEmails.principal);
  const h = await login(roleEmails.hod);
  const f = await login(roleEmails.fic);
  const l = await login(roleEmails.lead);

  const vr = await fetch(`${base}/api/venues`, { headers: { Cookie: p } });
  const vd = await vr.json();
  const list = Array.isArray(vd) ? vd : vd.venues || [];
  const venueId = (list.find((v) => String(v.name || "").startsWith("[LT]")) || list[0])?.id;

  console.log(`Endpoint                             | St |    Size |      p50 |      p95`);
  console.log(`-------------------------------------+----+---------+----------+---------`);
  await bench("GET /api/health", "/api/health");
  await bench("GET /api/events", "/api/events");
  await bench("GET /api/events?category=Tech", "/api/events?category=Tech&limit=100");
  await bench("GET /api/events?search=Summit", "/api/events?search=Summit&limit=50");
  await bench("GET /api/events/feed.ics", "/api/events/feed.ics");
  await bench("GET /api/notifications (principal)", "/api/notifications", { headers: { Cookie: p } });
  await bench("GET /api/workspace/events (lead)", "/api/workspace/events", { headers: { Cookie: l } });
  await bench("GET /api/fic/queue (fic)", "/api/fic/queue", { headers: { Cookie: f } });
  await bench("GET /api/hod/queue (hod)", "/api/hod/queue", { headers: { Cookie: h } });
  await bench("GET /api/principal/queue", "/api/principal/queue", { headers: { Cookie: p } });
  await bench("GET /api/reports/summary (json)", "/api/reports/summary", { headers: { Cookie: p } });
  await bench("GET /api/reports/summary?format=csv", "/api/reports/summary?format=csv", { headers: { Cookie: p } });
  if (venueId) {
    await bench("POST /api/conflicts/check", "/api/conflicts/check", {
      method: "POST",
      headers: { Cookie: l, "Content-Type": "application/json" },
      body: JSON.stringify({
        venueId,
        startTime: new Date(Date.now() + 2 * 864e5).toISOString(),
        endTime: new Date(Date.now() + 2 * 864e5 + 3 * 3600e3).toISOString(),
        category: "Tech",
        targetAudience: ["All Students"],
      }),
    });
  }
}

main().catch((err) => {
  console.error("Profile error:", err.message || err);
  process.exit(1);
});
