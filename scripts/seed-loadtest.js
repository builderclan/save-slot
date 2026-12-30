#!/usr/bin/env node
/**
 * SaveSlot Load-Test Bulk Seeder & Cleanup Script
 *
 * Safely seeds tagged, reversible load-test data into a local or explicitly
 * approved non-production PostgreSQL / Supabase dev database.
 *
 * Usage:
 *   node scripts/seed-loadtest.js --scale=small --dry-run
 *   ALLOW_REMOTE_SEED=true node scripts/seed-loadtest.js --scale=small
 *   ALLOW_REMOTE_SEED=true node scripts/seed-loadtest.js --cleanup
 *
 * PowerShell:
 *   $env:ALLOW_REMOTE_SEED="true"; node scripts/seed-loadtest.js --scale=small
 *   $env:ALLOW_REMOTE_SEED="true"; node scripts/seed-loadtest.js --cleanup
 */

const { Client } = require("pg");

// Load local env files if running in Node 20+
if (typeof process.loadEnvFile === "function") {
  try {
    process.loadEnvFile(".env.local");
  } catch {}
  try {
    process.loadEnvFile(".env");
  } catch {}
}

const SCALES = {
  small: {
    users: 200,
    events: 500,
    communities: 100,
    departments: 100,
    venues: 20,
    notificationsPerEvent: 4,
  },
  medium: {
    users: 400,
    events: 3000,
    communities: 150,
    departments: 120,
    venues: 40,
    notificationsPerEvent: 5,
  },
  large: {
    users: 600,
    events: 10000,
    communities: 200,
    departments: 150,
    venues: 60,
    notificationsPerEvent: 5,
  },
};

const LOADTEST_EMAIL_DOMAIN = "loadtest.save-slot.internal";
const LOADTEST_DEPT_PREFIX = "LT";
const LOADTEST_COMM_PREFIX = "lt-comm-";
const LOADTEST_EVENT_PREFIX = "lt-event-";
const LOADTEST_VENUE_PREFIX = "[LT] ";
const BATCH_SIZE = 250;

function parseArgs(argv) {
  const args = { scale: "small", cleanup: false, dryRun: false };
  for (const raw of argv) {
    if (raw === "--cleanup") args.cleanup = true;
    else if (raw === "--dry-run") args.dryRun = true;
    else if (raw.startsWith("--scale=")) {
      const value = raw.slice("--scale=".length).trim().toLowerCase();
      if (!SCALES[value]) {
        throw new Error(`Invalid --scale="${value}". Use: ${Object.keys(SCALES).join(", ")}`);
      }
      args.scale = value;
    }
  }
  return args;
}

function assertSafeTarget() {
  if (process.env.NODE_ENV === "production" || process.env.VERCEL === "1") {
    throw new Error(
      "SAFETY VIOLATION: seed-loadtest.js cannot run when NODE_ENV=production or VERCEL=1."
    );
  }

  let targetHost = process.env.DB_HOST || "";
  let targetDatabase = process.env.DB_NAME || "";

  if (process.env.DATABASE_URL) {
    try {
      const dummyClient = new Client({ connectionString: process.env.DATABASE_URL });
      targetHost = dummyClient.connectionParameters.host || "";
      targetDatabase = dummyClient.connectionParameters.database || "";
    } catch {
      targetHost = "";
      targetDatabase = "";
    }
  }

  const isLocalHost =
    targetHost === "localhost" ||
    targetHost === "127.0.0.1" ||
    targetHost === "::1" ||
    targetHost === "db" ||
    targetHost === "postgres";

  const prodLabelRegex = /(^|[_\W])(prod|production|live)($|[_\W])/i;
  if (prodLabelRegex.test(targetDatabase) || prodLabelRegex.test(targetHost)) {
    throw new Error(
      `SAFETY VIOLATION: Detected production-named database target (host: '${targetHost}', db: '${targetDatabase}').`
    );
  }

  if (!isLocalHost && process.env.ALLOW_REMOTE_SEED !== "true") {
    throw new Error(
      `SAFETY VIOLATION: Non-local database host '${targetHost}'. ` +
        `If this is your dev Supabase database, explicitly set ALLOW_REMOTE_SEED=true.`
    );
  }

  return { targetHost, targetDatabase, isLocalHost };
}

function createPgClient() {
  const rejectUnauthorized = process.env.DB_SSL_REJECT_UNAUTHORIZED === "true";

  if (process.env.DATABASE_URL) {
    return new Client({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized },
    });
  }

  const password = process.env.DB_PASSWORD || process.env.DB_password;
  const host = process.env.DB_HOST;
  const port = parseInt(process.env.DB_PORT || "6543", 10);
  const database = process.env.DB_NAME || "postgres";
  const user = process.env.DB_USER;

  if (!password || !host || !user) {
    throw new Error(
      "Missing DB credentials. Provide DATABASE_URL or DB_HOST, DB_USER, and DB_PASSWORD."
    );
  }

  return new Client({
    host,
    port,
    database,
    user,
    password,
    ssl: { rejectUnauthorized },
  });
}

function computeAcademicYear(isoDate, startMonth = 7, timeZone = "Asia/Kolkata") {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
  }).formatToParts(new Date(isoDate));
  const yr = parseInt(parts.find((p) => p.type === "year")?.value || "", 10);
  const month = parseInt(parts.find((p) => p.type === "month")?.value || "", 10);
  const startYear = month >= startMonth ? yr : yr - 1;
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`;
}

function pad(num, width = 3) {
  return String(num).padStart(width, "0");
}

function pick(arr, idx) {
  return arr[idx % arr.length];
}

function makePlaceholders(rowCount, colsPerRow, startIndex = 1, casts = {}) {
  const rows = [];
  let idx = startIndex;
  for (let r = 0; r < rowCount; r++) {
    const cols = [];
    for (let c = 0; c < colsPerRow; c++) {
      const cast = casts[c] ? `::${casts[c]}` : "";
      cols.push(`$${idx++}${cast}`);
    }
    rows.push(`(${cols.join(", ")})`);
  }
  return rows.join(", ");
}

async function batchInsert(client, sqlPrefix, rows, colsPerRow, sqlSuffix = "", casts = {}) {
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const chunk = rows.slice(i, i + BATCH_SIZE);
    const values = [];
    for (const row of chunk) {
      values.push(...row);
    }
    const placeholders = makePlaceholders(chunk.length, colsPerRow, 1, casts);
    await client.query(`${sqlPrefix} VALUES ${placeholders} ${sqlSuffix}`, values);
  }
}

async function cleanupLoadtestData(client, dryRun) {
  console.log(dryRun ? "Dry-run cleanup counts:" : "Cleaning up load-test data...");

  const counts = await Promise.all([
    client.query("SELECT COUNT(*)::int AS c FROM events WHERE slug LIKE $1", [
      `${LOADTEST_EVENT_PREFIX}%`,
    ]),
    client.query("SELECT COUNT(*)::int AS c FROM communities WHERE slug LIKE $1", [
      `${LOADTEST_COMM_PREFIX}%`,
    ]),
    client.query("SELECT COUNT(*)::int AS c FROM departments WHERE code LIKE $1", [
      `${LOADTEST_DEPT_PREFIX}%`,
    ]),
    client.query("SELECT COUNT(*)::int AS c FROM venues WHERE name LIKE $1", [
      `${LOADTEST_VENUE_PREFIX}%`,
    ]),
    client.query("SELECT COUNT(*)::int AS c FROM public.users WHERE email LIKE $1", [
      `%@${LOADTEST_EMAIL_DOMAIN}`,
    ]),
    client.query(
      "SELECT COUNT(*)::int AS c FROM auth.users WHERE email LIKE $1 OR COALESCE((raw_app_meta_data->>'saveslot_loadtest')::boolean, false) = true",
      [`%@${LOADTEST_EMAIL_DOMAIN}`]
    ),
  ]);

  console.log(
    `  events=${counts[0].rows[0].c}, communities=${counts[1].rows[0].c}, ` +
      `departments=${counts[2].rows[0].c}, venues=${counts[3].rows[0].c}, ` +
      `public.users=${counts[4].rows[0].c}, auth.users=${counts[5].rows[0].c}`
  );

  if (dryRun) {
    console.log("Dry-run complete. No rows deleted.");
    return;
  }

  await client.query("BEGIN");
  try {
    // Cascades delete event_stage2_approvals, event_approvals, event_reports, notifications
    await client.query("DELETE FROM events WHERE slug LIKE $1", [`${LOADTEST_EVENT_PREFIX}%`]);
    await client.query("DELETE FROM event_reference_counters WHERE host_code LIKE $1", [
      "LT%",
    ]);
    await client.query("DELETE FROM communities WHERE slug LIKE $1", [
      `${LOADTEST_COMM_PREFIX}%`,
    ]);
    await client.query("DELETE FROM departments WHERE code LIKE $1", [
      `${LOADTEST_DEPT_PREFIX}%`,
    ]);
    await client.query("DELETE FROM venues WHERE name LIKE $1", [
      `${LOADTEST_VENUE_PREFIX}%`,
    ]);
    await client.query("DELETE FROM public.users WHERE email LIKE $1", [
      `%@${LOADTEST_EMAIL_DOMAIN}`,
    ]);
    await client.query(
      "DELETE FROM auth.identities WHERE user_id IN (SELECT id FROM auth.users WHERE email LIKE $1 OR COALESCE((raw_app_meta_data->>'saveslot_loadtest')::boolean, false) = true)",
      [`%@${LOADTEST_EMAIL_DOMAIN}`]
    );
    await client.query(
      "DELETE FROM auth.users WHERE email LIKE $1 OR COALESCE((raw_app_meta_data->>'saveslot_loadtest')::boolean, false) = true",
      [`%@${LOADTEST_EMAIL_DOMAIN}`]
    );
    await client.query("COMMIT");
    console.log("✓ Load-test cleanup completed.");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  }
}

async function seedLoadtestData(client, scaleName, dryRun) {
  const cfg = SCALES[scaleName];
  const password = process.env.LOADTEST_PASSWORD || "loadtest123";

  console.log(`\nLoad-test plan (scale=${scaleName}):`);
  console.log(`  users:       ${cfg.users} (@${LOADTEST_EMAIL_DOMAIN})`);
  console.log(`  departments: ${cfg.departments} (${LOADTEST_DEPT_PREFIX}001..${pad(cfg.departments)})`);
  console.log(`  communities: ${cfg.communities} (${LOADTEST_COMM_PREFIX}001..${pad(cfg.communities)})`);
  console.log(`  venues:      ${cfg.venues} (${LOADTEST_VENUE_PREFIX}Venue 01..${pad(cfg.venues, 2)})`);
  console.log(`  events:      ${cfg.events} (${LOADTEST_EVENT_PREFIX}0001..${pad(cfg.events, 4)})`);
  console.log(`  notif est.:  ~${cfg.events * cfg.notificationsPerEvent}`);

  if (dryRun) {
    console.log("\nDry-run complete. No rows written.");
    return;
  }

  const startMs = Date.now();

  // Read college settings for academic year / timezone consistency
  const settingsRes = await client.query(
    "SELECT short_code, academic_year_start_month, timezone FROM college_settings WHERE id = 1 LIMIT 1"
  );
  const shortCode = settingsRes.rows[0]?.short_code || "AISAT";
  const ayStartMonth = settingsRes.rows[0]?.academic_year_start_month || 7;
  const timezone = settingsRes.rows[0]?.timezone || "Asia/Kolkata";

  // 1. Venues
  console.log("\n[1/7] Seeding venues...");
  const venueBuildings = [
    "Main Academic Block",
    "Engineering Quad",
    "CS Center",
    "Innovation Wing",
    "Auditorium Complex",
  ];
  const venueRows = [];
  for (let i = 1; i <= cfg.venues; i++) {
    venueRows.push([
      `${LOADTEST_VENUE_PREFIX}Hall ${pad(i, 2)}`,
      pick(venueBuildings, i),
      50 + ((i * 35) % 550),
      `Floor ${(i % 4) + 1}, Room ${100 + i}`,
      "Load-test synthetic venue",
      true,
    ]);
  }
  await batchInsert(
    client,
    "INSERT INTO venues (name, building, capacity, address, notes, is_active)",
    venueRows,
    6,
    "ON CONFLICT (building, name) DO NOTHING"
  );
  const venueRes = await client.query(
    "SELECT id, name FROM venues WHERE name LIKE $1 ORDER BY name ASC",
    [`${LOADTEST_VENUE_PREFIX}%`]
  );
  const venuesList = venueRes.rows;
  console.log(`  ✓ ${venuesList.length} load-test venues ready.`);

  // 2. Users (hash password once via pgcrypto for speed)
  console.log("[2/7] Seeding auth + public users...");
  const roleDistribution = buildRoleList(cfg.users);
  const hashRes = await client.query("SELECT crypt($1, gen_salt('bf')) AS pw_hash", [password]);
  const pwHash = hashRes.rows[0].pw_hash;

  // Insert in batches into auth.users using deterministic email upsert check
  const existingAuthRes = await client.query(
    "SELECT id, email FROM auth.users WHERE email LIKE $1",
    [`%@${LOADTEST_EMAIL_DOMAIN}`]
  );
  const existingByEmail = new Map(existingAuthRes.rows.map((r) => [r.email, r.id]));

  const newAuthRows = [];
  const plannedUsers = [];

  for (let i = 1; i <= cfg.users; i++) {
    const role = roleDistribution[i - 1];
    const email = `lt.${role}.${pad(i, 4)}@${LOADTEST_EMAIL_DOMAIN}`;
    const fullName = `LT ${role.toUpperCase()} ${pad(i, 4)}`;
    const designation = makeDesignation(role, i);
    plannedUsers.push({ email, fullName, role, designation });

    if (!existingByEmail.has(email)) {
      newAuthRows.push([
        email,
        pwHash,
        JSON.stringify({ full_name: fullName, role }),
      ]);
    }
  }

  for (let i = 0; i < newAuthRows.length; i += BATCH_SIZE) {
    const chunk = newAuthRows.slice(i, i + BATCH_SIZE);
    const values = [];
    for (const r of chunk) values.push(...r);
    const rowSql = chunk
      .map(
        (_, idx) =>
          `(gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $${
            idx * 3 + 1
          }, $${idx * 3 + 2}, NOW(), '{"provider":"email","providers":["email"],"saveslot_loadtest":true}'::jsonb, $${
            idx * 3 + 3
          }::jsonb, false, false, false, NOW(), NOW(), '', '', '', '', '', '', '')`
      )
      .join(", ");
    await client.query(
      `INSERT INTO auth.users (
        id, instance_id, aud, role, email, encrypted_password,
        email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
        is_super_admin, is_sso_user, is_anonymous, created_at, updated_at,
        confirmation_token, recovery_token, email_change_token_new, email_change,
        email_change_token_current, phone_change, phone_change_token
      ) VALUES ${rowSql}`,
      values
    );
  }

  const allAuthRes = await client.query(
    "SELECT id, email FROM auth.users WHERE email LIKE $1 ORDER BY email ASC",
    [`%@${LOADTEST_EMAIL_DOMAIN}`]
  );
  const authIdByEmail = new Map(allAuthRes.rows.map((r) => [r.email, r.id]));

  // Identities
  const identityRows = [];
  for (const u of plannedUsers) {
    const uid = authIdByEmail.get(u.email);
    if (!uid) continue;
    identityRows.push([uid, JSON.stringify({ sub: uid, email: u.email }), "email", uid]);
  }
  for (let i = 0; i < identityRows.length; i += BATCH_SIZE) {
    const chunk = identityRows.slice(i, i + BATCH_SIZE);
    const values = [];
    for (const r of chunk) values.push(...r);
    const rowSql = chunk
      .map(
        (_, idx) =>
          `(gen_random_uuid(), $${idx * 4 + 1}::uuid, $${idx * 4 + 2}::jsonb, $${
            idx * 4 + 3
          }, $${idx * 4 + 4}, NOW(), NOW(), NOW())`
      )
      .join(", ");
    await client.query(
      `INSERT INTO auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
       VALUES ${rowSql}
       ON CONFLICT (provider, provider_id) DO NOTHING`,
      values
    );
  }

  // Public users
  const publicUserRows = [];
  const usersByRole = {
    principal: [],
    vice_principal: [],
    admin: [],
    hod: [],
    staff: [],
    fic: [],
    lead: [],
  };
  for (const u of plannedUsers) {
    const uid = authIdByEmail.get(u.email);
    if (!uid) continue;
    publicUserRows.push([uid, u.email, u.fullName, u.role, u.designation, true]);
    usersByRole[u.role].push({ id: uid, ...u });
  }
  await batchInsert(
    client,
    "INSERT INTO public.users (id, email, full_name, role, designation, is_active)",
    publicUserRows,
    6,
    "ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name, role = EXCLUDED.role, designation = EXCLUDED.designation, is_active = true"
  );
  console.log(
    `  ✓ ${publicUserRows.length} users ready (hod=${usersByRole.hod.length}, staff=${usersByRole.staff.length}, fic=${usersByRole.fic.length}, lead=${usersByRole.lead.length}).`
  );

  // 3. Departments (respect unique partial indexes on hod_user_id and acting_hod_user_id)
  console.log("[3/7] Seeding departments...");
  const deptRows = [];
  for (let i = 1; i <= cfg.departments; i++) {
    const code = `${LOADTEST_DEPT_PREFIX}${pad(i, 3)}`;
    const name = `[LT] Department ${pad(i, 3)}`;
    const hodId = i <= usersByRole.hod.length ? usersByRole.hod[i - 1].id : null;
    const actingHodId =
      i <= usersByRole.staff.length && usersByRole.staff[i - 1].id !== hodId
        ? usersByRole.staff[i - 1].id
        : null;
    const isActingActive = actingHodId !== null && hodId === null;
    deptRows.push([name, code, hodId, actingHodId, isActingActive, true]);
  }
  await batchInsert(
    client,
    "INSERT INTO departments (name, code, hod_user_id, acting_hod_user_id, is_acting_hod_active, is_active)",
    deptRows,
    6,
    "ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, is_active = true"
  );
  const deptRes = await client.query(
    "SELECT id, code, hod_user_id, acting_hod_user_id FROM departments WHERE code LIKE $1 ORDER BY code ASC",
    [`${LOADTEST_DEPT_PREFIX}%`]
  );
  const deptsList = deptRes.rows;

  // Assign staff/hod users to departments (batch update)
  const deptMembersRows = [];
  for (let i = 0; i < deptsList.length; i++) {
    const d = deptsList[i];
    if (d.acting_hod_user_id) {
      deptMembersRows.push([d.id, d.acting_hod_user_id, "staff", "active"]);
    }
  }
  if (deptMembersRows.length > 0) {
    await batchInsert(
      client,
      "INSERT INTO department_members (department_id, user_id, role, status)",
      deptMembersRows,
      4,
      "ON CONFLICT (department_id, user_id) DO UPDATE SET role = EXCLUDED.role, status = 'active'"
    );
  }
  console.log(`  ✓ ${deptsList.length} departments ready.`);

  // 4. Communities
  console.log("[4/7] Seeding communities...");
  const commCategories = ["Tech", "Arts", "Sports", "Academic", "Career", "Social"];
  const commRows = [];
  for (let i = 1; i <= cfg.communities; i++) {
    const code = `LTC${pad(i, 3)}`;
    const slug = `${LOADTEST_COMM_PREFIX}${pad(i, 3)}`;
    const scope = i % 3 === 0 ? "external" : "internal";
    const category = pick(commCategories, i);
    commRows.push([
      `[LT] Community ${pad(i, 3)}`,
      slug,
      code,
      scope,
      category,
      `Load-test synthetic ${scope} community #${i} (${category}).`,
      "approved",
    ]);
  }
  await batchInsert(
    client,
    "INSERT INTO communities (name, slug, code, scope, category, description, status)",
    commRows,
    7,
    "ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, scope = EXCLUDED.scope, category = EXCLUDED.category, status = 'approved'"
  );
  const commRes = await client.query(
    "SELECT id, slug, code, scope FROM communities WHERE slug LIKE $1 ORDER BY slug ASC",
    [`${LOADTEST_COMM_PREFIX}%`]
  );
  const commsList = commRes.rows;

  // Community members (assign 1 lead + 1 fic per community using round-robin)
  const commMembersRows = [];
  const commMemberSeen = new Set();
  for (let i = 0; i < commsList.length; i++) {
    const c = commsList[i];
    const lead = pick(usersByRole.lead, i);
    const fic = pick(usersByRole.fic, i);
    if (lead && !commMemberSeen.has(`${c.id}:${lead.id}`)) {
      commMemberSeen.add(`${c.id}:${lead.id}`);
      commMembersRows.push([c.id, lead.id, "lead", "active"]);
    }
    if (fic && !commMemberSeen.has(`${c.id}:${fic.id}`)) {
      commMemberSeen.add(`${c.id}:${fic.id}`);
      commMembersRows.push([c.id, fic.id, "fic", "active"]);
    }
  }
  await batchInsert(
    client,
    "INSERT INTO community_members (community_id, user_id, role, status)",
    commMembersRows,
    4,
    "ON CONFLICT (community_id, user_id) DO UPDATE SET role = EXCLUDED.role, status = 'active'"
  );
  console.log(`  ✓ ${commsList.length} communities and ${commMembersRows.length} memberships ready.`);

  // 5. Events
  console.log("[5/7] Seeding events...");
  const eventCategories = ["Tech", "Workshop", "Academic", "Career", "Arts", "Social", "Sports"];
  const titleWordsA = [
    "Cloud",
    "Systems",
    "Robotics",
    "Design",
    "Security",
    "AI",
    "Embedded",
    "Data",
    "Web",
    "Startup",
  ];
  const titleWordsB = [
    "Summit",
    "Workshop",
    "Bootcamp",
    "Colloquium",
    "Hackathon",
    "Showcase",
    "Talk",
    "Clinic",
    "Arena",
    "Jam",
  ];
  const now = Date.now();
  const DAY_MS = 24 * 60 * 60 * 1000;
  const hostCounters = new Map(); // `${ay}::${hostCode}` -> seq
  const usedVenueSlots = new Set();
  const existingSlotsRes = await client.query(
    "SELECT venue_id, start_time, end_time FROM events WHERE venue_id IS NOT NULL AND status NOT IN ('cancelled', 'rejected', 'draft')"
  );
  const existingRangesByVenue = new Map();
  for (const r of existingSlotsRes.rows) {
    const arr = existingRangesByVenue.get(r.venue_id) || [];
    arr.push([new Date(r.start_time).getTime(), new Date(r.end_time).getTime()]);
    existingRangesByVenue.set(r.venue_id, arr);
  }
  const overlapsExisting = (venueId, sMs, eMs) => {
    const arr = existingRangesByVenue.get(venueId);
    if (!arr) return false;
    for (let j = 0; j < arr.length; j++) {
      if (sMs < arr[j][1] && eMs > arr[j][0]) return true;
    }
    return false;
  };
  const eventRows = [];
  const plannedEventsMeta = [];

  for (let i = 1; i <= cfg.events; i++) {
    const slug = `${LOADTEST_EVENT_PREFIX}${pad(i, 5)}`;
    const originRoll = i % 20;
    const originType = originRoll < 12 ? "community" : originRoll < 19 ? "department" : "college";
    const comm = originType === "community" ? pick(commsList, i) : null;
    const dept = originType === "department" ? pick(deptsList, i) : null;
    const venue = venuesList[i % venuesList.length];
    const creator =
      originType === "community"
        ? pick(usersByRole.lead, i)
        : originType === "department"
          ? pick(usersByRole.staff, i)
          : pick(usersByRole.principal, 0);
    const coordinator =
      originType === "community" ? pick(usersByRole.fic, i) : pick(usersByRole.staff, i);
    const reviewer = pick(usersByRole.principal, 0);

    // Guarantee non-overlapping venue slots to satisfy events_no_overlapping_active_venue_bookings.
    // Partition events round-robin by venue, then assign sequential non-overlapping 4h slots.
    const venueIdx = i % venuesList.length;
    const slotInVenue = Math.floor(i / venuesList.length);
    let startMsOffset;
    if (i % 10 === 0) {
      // Dense next 14 days: 3 non-overlapping 3h slots per day (09:00, 13:00, 17:00)
      const denseIdx = Math.floor(slotInVenue / 2);
      const dayOffset = (denseIdx % 14) + 1;
      const hourSlot = [9, 13, 17][denseIdx % 3];
      startMsOffset = dayOffset * DAY_MS + hourSlot * 3600 * 1000;
    } else if (i % 20 < 11) {
      // Past 365 days: sequential day slots going backward
      const dayOffset = (slotInVenue * 13 + venueIdx) % 360 + 1;
      const hourSlot = [8, 12, 16][slotInVenue % 3];
      startMsOffset = -dayOffset * DAY_MS + hourSlot * 3600 * 1000;
    } else {
      // Future 15..365 days: sequential day slots going forward
      const dayOffset = (slotInVenue * 11 + venueIdx) % 350 + 15;
      const hourSlot = [8, 12, 16][slotInVenue % 3];
      startMsOffset = dayOffset * DAY_MS + hourSlot * 3600 * 1000;
    }

    const startDate = new Date(now + startMsOffset);
    startDate.setUTCMinutes(0, 0, 0);
    const durationHours = 2; // 2h keeps 4h-spaced slots guaranteed non-overlapping
    let candidateStartMs = startDate.getTime();
    let candidateEndMs = candidateStartMs + durationHours * 3600 * 1000;
    while (
      usedVenueSlots.has(
        `${venue.id}::${new Date(candidateStartMs).toISOString().slice(0, 10)}::${new Date(candidateStartMs).getUTCHours()}`
      ) ||
      overlapsExisting(venue.id, candidateStartMs, candidateEndMs)
    ) {
      candidateStartMs += DAY_MS;
      candidateEndMs = candidateStartMs + durationHours * 3600 * 1000;
    }
    startDate.setTime(candidateStartMs);
    usedVenueSlots.add(
      `${venue.id}::${startDate.toISOString().slice(0, 10)}::${startDate.getUTCHours()}`
    );
    const endDate = new Date(candidateEndMs);
    const academicYear = computeAcademicYear(startDate.toISOString(), ayStartMonth, timezone);

    const status = pickEventStatus(i, startMsOffset < 0);
    const hostCode = comm ? comm.code : dept ? dept.code : "COL";
    let referenceNumber = null;
    if (
      status === "published" ||
      status === "completed" ||
      status === "pending_report_verification"
    ) {
      const cKey = `${academicYear}::${hostCode}`;
      const nextSeq = (hostCounters.get(cKey) || 0) + 1;
      hostCounters.set(cKey, nextSeq);
      referenceNumber = `${shortCode}/${academicYear}/${hostCode}/${pad(nextSeq, 3)}`;
    }

    const audience = buildAudience(i, deptsList);
    const audienceLabels = buildAudienceLabels(audience);
    const category = pick(eventCategories, i * 3);
    const title = `[LT] ${pick(titleWordsA, i)} ${pick(titleWordsB, Math.floor(i / 3))} #${i}`;
    const budget = status === "draft" ? "0" : String(((i % 15) + 1) * 2500);

    plannedEventsMeta.push({
      slug,
      originType,
      commId: comm ? comm.id : null,
      deptId: dept ? dept.id : null,
      deptHodId: dept ? dept.hod_user_id : null,
      status,
      creator,
      coordinator,
      reviewer,
      startIso: startDate.toISOString(),
    });

    eventRows.push([
      originType,
      comm ? comm.id : null,
      dept ? dept.id : null,
      venue.id,
      coordinator ? coordinator.id : null,
      referenceNumber,
      academicYear,
      title,
      slug,
      `Load-test event #${i} in ${category} hosted at ${venue.name}. Used to benchmark calendar search, filtering, and conflict detection.`,
      category,
      audienceLabels,
      JSON.stringify(audience),
      ["loadtest", category.toLowerCase(), originType],
      startDate.toISOString(),
      endDate.toISOString(),
      timezone,
      venue.name,
      i % 15 === 0,
      budget,
      i % 3 === 0 ? "Department Budget" : i % 3 === 1 ? "Sponsor" : "No Cost",
      status,
      status === "rejected" ? "Load-test synthetic rejection reason." : null,
      creator ? creator.id : null,
      ["published", "completed", "pending_report_verification", "rejected"].includes(status)
        ? reviewer?.id || null
        : null,
    ]);
  }

  // Delete & re-insert existing lt-events only if none match? Better: skip duplicates by slug query
  const existingEvRes = await client.query(
    "SELECT slug FROM events WHERE slug LIKE $1",
    [`${LOADTEST_EVENT_PREFIX}%`]
  );
  const existingSlugs = new Set(existingEvRes.rows.map((r) => r.slug));
  const toInsertEvents = eventRows.filter((row) => !existingSlugs.has(row[8]));

  if (toInsertEvents.length > 0) {
    await batchInsert(
      client,
      `INSERT INTO events (
        origin_type, community_id, department_id, venue_id, coordinator_id,
        reference_number, academic_year, title, slug, description, category,
        target_audience, audience, tags, start_time, end_time, timezone,
        location_name, is_virtual, estimated_budget, funding_source, status,
        rejection_reason, created_by, reviewed_by
      )`,
      toInsertEvents,
      25,
      "ON CONFLICT (reference_number) DO NOTHING",
      { 12: "jsonb" }
    );
  }

  const evRes = await client.query(
    "SELECT id, slug FROM events WHERE slug LIKE $1 ORDER BY slug ASC",
    [`${LOADTEST_EVENT_PREFIX}%`]
  );
  const eventIdBySlug = new Map(evRes.rows.map((r) => [r.slug, r.id]));
  console.log(`  ✓ ${evRes.rows.length} load-test events ready (${toInsertEvents.length} newly inserted).`);

  // Keep reference counters ahead
  const counterRows = [];
  for (const [k, seq] of hostCounters.entries()) {
    const [ay, hostCode] = k.split("::");
    counterRows.push([ay, hostCode, seq]);
  }
  if (counterRows.length > 0) {
    await batchInsert(
      client,
      "INSERT INTO event_reference_counters (academic_year, host_code, last_seq)",
      counterRows,
      3,
      "ON CONFLICT (academic_year, host_code) DO UPDATE SET last_seq = GREATEST(event_reference_counters.last_seq, EXCLUDED.last_seq)"
    );
  }

  // 6. Stage 2 approvals, audit logs, reports
  console.log("[6/7] Seeding stage2 approvals, audit logs, and reports...");
  const existingStage2Res = await client.query(
    "SELECT DISTINCT event_id FROM event_stage2_approvals WHERE event_id IN (SELECT id FROM events WHERE slug LIKE $1)",
    [`${LOADTEST_EVENT_PREFIX}%`]
  );
  const existingApprovalsRes = await client.query(
    "SELECT DISTINCT event_id FROM event_approvals WHERE event_id IN (SELECT id FROM events WHERE slug LIKE $1)",
    [`${LOADTEST_EVENT_PREFIX}%`]
  );
  const existingReportsRes = await client.query(
    "SELECT DISTINCT event_id FROM event_reports WHERE event_id IN (SELECT id FROM events WHERE slug LIKE $1)",
    [`${LOADTEST_EVENT_PREFIX}%`]
  );
  const existingNotifsRes = await client.query(
    "SELECT DISTINCT event_id FROM notifications WHERE event_id IN (SELECT id FROM events WHERE slug LIKE $1)",
    [`${LOADTEST_EVENT_PREFIX}%`]
  );
  const hasStage2 = new Set(existingStage2Res.rows.map((r) => r.event_id));
  const hasApproval = new Set(existingApprovalsRes.rows.map((r) => r.event_id));
  const hasReport = new Set(existingReportsRes.rows.map((r) => r.event_id));
  const hasNotif = new Set(existingNotifsRes.rows.map((r) => r.event_id));

  const stage2Rows = [];
  const auditRows = [];
  const reportRows = [];
  const notifRows = [];

  for (let i = 0; i < plannedEventsMeta.length; i++) {
    const m = plannedEventsMeta[i];
    const eventId = eventIdBySlug.get(m.slug);
    if (!eventId) continue;

    if (
      !hasStage2.has(eventId) &&
      (m.originType === "community" || m.originType === "department")
    ) {
      const s2Status =
        m.status === "pending_stage2" || m.status === "draft"
          ? "pending"
          : m.status === "rejected"
            ? "rejected"
            : "approved";
      const actorId =
        s2Status === "pending"
          ? null
          : m.originType === "department"
            ? m.deptHodId || m.coordinator?.id || null
            : m.coordinator?.id || null;
      const reportVerifyStatus =
        m.status === "completed" ? "verified" : "pending";

      stage2Rows.push([
        eventId,
        m.originType,
        m.originType === "department" ? m.deptId : null,
        m.originType === "community" ? m.commId : null,
        true,
        s2Status,
        actorId,
        actorId ? m.startIso : null,
        s2Status === "rejected" ? "Rejected during load test." : null,
        reportVerifyStatus,
        reportVerifyStatus === "verified" ? actorId : null,
        reportVerifyStatus === "verified" ? m.startIso : null,
      ]);
    }

    // Audit trail
    if (!hasApproval.has(eventId) && m.creator) {
      auditRows.push([
        eventId,
        "submission",
        "submitted",
        m.creator.id,
        m.creator.fullName,
        m.creator.role,
        null,
      ]);
    }
    if (
      !hasApproval.has(eventId) &&
      m.status !== "draft" &&
      m.status !== "pending_stage2" &&
      m.coordinator
    ) {
      auditRows.push([
        eventId,
        m.originType === "department" ? "stage2_hod" : "stage2_fic",
        m.status === "rejected" ? "rejected" : "approved",
        m.coordinator.id,
        m.coordinator.fullName,
        m.coordinator.role,
        m.status === "rejected" ? "Load-test rejection." : null,
      ]);
    }
    if (
      !hasApproval.has(eventId) &&
      ["published", "pending_report_verification", "completed"].includes(m.status) &&
      m.reviewer
    ) {
      auditRows.push([
        eventId,
        "executive",
        "approved",
        m.reviewer.id,
        m.reviewer.fullName,
        m.reviewer.role,
        null,
      ]);
    }

    // Closure reports
    if (
      !hasReport.has(eventId) &&
      (m.status === "completed" || m.status === "pending_report_verification")
    ) {
      reportRows.push([
        eventId,
        String(((i % 10) + 1) * 1800),
        i % 2 === 0 ? "Department Budget" : "Sponsor",
        "Synthetic load-test fund note.",
        40 + (i % 180),
        3 + (i % 10),
        i % 25,
        "Synthetic post-event summary for load testing summary register queries.",
        "Measured participation, feedback, and completion outcomes.",
        m.creator?.id || null,
      ]);
    }

    // Notifications
    if (!hasNotif.has(eventId)) {
      const targets = [m.creator, m.coordinator, m.reviewer].filter(Boolean);
      for (let n = 0; n < Math.min(cfg.notificationsPerEvent, targets.length + 1); n++) {
        const recipient = targets[n % targets.length];
        if (!recipient) continue;
        notifRows.push([
          recipient.id,
          eventId,
          m.status === "rejected" ? "event_rejected" : "event_update",
          `[LT] Update on event #${i + 1}`,
          `Status is now ${m.status}.`,
          n % 3 === 0, // ~33% read, 67% unread
        ]);
      }
    }
  }

  await client.query("BEGIN");
  try {
    if (stage2Rows.length > 0) {
      await batchInsert(
        client,
        `INSERT INTO event_stage2_approvals (
          event_id, entity_type, department_id, community_id, is_primary,
          approval_status, approved_by, approved_at, approval_remarks,
          report_verify_status, report_verified_by, report_verified_at
        )`,
        stage2Rows,
        12,
        "ON CONFLICT DO NOTHING"
      );
    }
    if (auditRows.length > 0) {
      await batchInsert(
        client,
        `INSERT INTO event_approvals (
          event_id, stage, action, actor_id, actor_name_snapshot, actor_role_snapshot, remarks
        )`,
        auditRows,
        7
      );
    }
    if (reportRows.length > 0) {
      await batchInsert(
        client,
        `INSERT INTO event_reports (
          event_id, actual_fund_used, funding_source, fund_notes,
          student_count, faculty_count, external_count, summary, outcomes, submitted_by
        )`,
        reportRows,
        10,
        "ON CONFLICT (event_id) DO NOTHING"
      );
    }

    console.log(
      `  ✓ stage2=${stage2Rows.length}, approvals=${auditRows.length}, reports=${reportRows.length}`
    );

    // 7. Notifications
    console.log("[7/7] Seeding notifications...");
    if (notifRows.length > 0) {
      await batchInsert(
        client,
        "INSERT INTO notifications (user_id, event_id, type, title, message, is_read)",
        notifRows,
        6
      );
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  }
  console.log(`  ✓ ${notifRows.length} notifications inserted.`);

  const elapsed = ((Date.now() - startMs) / 1000).toFixed(1);
  console.log(`\n=======================================================`);
  console.log(`LOAD-TEST SEED (${scaleName}) COMPLETED in ${elapsed}s`);
  console.log(
    `Credentials configured for @${LOADTEST_EMAIL_DOMAIN} (${
      process.env.LOADTEST_PASSWORD ? "from LOADTEST_PASSWORD env var" : "default dev password"
    }).`
  );
  console.log(`=======================================================`);
}

function buildRoleList(total) {
  const principalCount = 1;
  const vpCount = 1;
  const adminCount = 2;
  const remaining = Math.max(0, total - (principalCount + vpCount + adminCount));
  const hodCount = Math.floor(remaining * 0.25);
  const staffCount = Math.floor(remaining * 0.16);
  const ficCount = Math.floor(remaining * 0.20);
  const leadCount = remaining - (hodCount + staffCount + ficCount);

  return [
    ...Array(principalCount).fill("principal"),
    ...Array(vpCount).fill("vice_principal"),
    ...Array(adminCount).fill("admin"),
    ...Array(hodCount).fill("hod"),
    ...Array(staffCount).fill("staff"),
    ...Array(ficCount).fill("fic"),
    ...Array(leadCount).fill("lead"),
  ];
}

function makeDesignation(role, idx) {
  switch (role) {
    case "principal":
      return "Principal (Load Test)";
    case "vice_principal":
      return "Vice Principal (Load Test)";
    case "admin":
      return "System Admin (Load Test)";
    case "hod":
      return `Professor & HOD (LT ${idx})`;
    case "staff":
      return `Assistant Professor (LT ${idx})`;
    case "fic":
      return `Faculty In-Charge (LT ${idx})`;
    default:
      return `Student Lead (LT ${idx})`;
  }
}

function pickEventStatus(i, isPast) {
  if (isPast) {
    const r = i % 10;
    if (r < 7) return "completed";
    if (r < 9) return "pending_report_verification";
    return "cancelled";
  }
  const r = i % 20;
  if (r < 11) return "published";
  if (r < 14) return "pending_executive";
  if (r < 17) return "pending_stage2";
  if (r < 19) return "draft";
  return "rejected";
}

function buildAudience(i, deptsList) {
  if (i % 7 === 0) {
    return { departments: [], students: true, studentYears: [], faculty: true, staff: true };
  }
  const years = ["1st Year", "2nd Year", "3rd Year", "4th Year"];
  const pickedYears = i % 3 === 0 ? [pick(years, i), pick(years, i + 1)] : [pick(years, i)];
  const pickedDepts =
    deptsList.length > 0 && i % 2 === 0
      ? [pick(deptsList, i).code]
      : deptsList.length > 1 && i % 5 === 0
        ? [pick(deptsList, i).code, pick(deptsList, i + 1).code]
        : [];
  return {
    departments: pickedDepts,
    students: true,
    studentYears: pickedYears,
    faculty: i % 4 === 0,
    staff: false,
  };
}

function buildAudienceLabels(audience) {
  if (
    audience.departments.length === 0 &&
    audience.students &&
    audience.studentYears.length === 0 &&
    audience.faculty &&
    audience.staff
  ) {
    return ["All Campus"];
  }
  return [
    ...(audience.departments.length > 0 ? audience.departments : ["All Departments"]),
    ...(audience.students
      ? audience.studentYears.length > 0
        ? audience.studentYears.map((y) => `${y} Students`)
        : ["All Student Years"]
      : []),
    ...(audience.faculty ? ["Faculty"] : []),
    ...(audience.staff ? ["Staff"] : []),
  ];
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const { targetHost, targetDatabase, isLocalHost } = assertSafeTarget();
  console.log(
    `Target DB: host='${targetHost || "unknown"}', db='${targetDatabase || "postgres"}', local=${isLocalHost}`
  );

  const client = createPgClient();
  await client.connect();
  try {
    if (args.cleanup) {
      await cleanupLoadtestData(client, args.dryRun);
    } else {
      await seedLoadtestData(client, args.scale, args.dryRun);
    }
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("\nLoad-test seed error:", err.message || err);
  process.exit(1);
});
