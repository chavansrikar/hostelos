/**
 * Seed the Neon database with the deterministic DEMO dataset (visibly labelled
 * DEMO DATA in the app). Truncates all application tables first.
 *
 * Usage:
 *   set -a; . ./.env.local; set +a
 *   SEED_DEMO_CONFIRM=1 npx jiti scripts/seed-neon.ts
 */
import { withServiceTx, withUserContext } from "@/lib/db/client";
import { seedNeonFromDemo } from "@/lib/db/seed-neon";
import { loadSnapshotFromClient } from "@/lib/db/snapshot";
import { seedUuid } from "@/lib/db/ids";
import { verifyPassword } from "@/lib/db/auth";
import { generateDemoDb } from "@/lib/data/seed";
import { DEMO_PASSWORD } from "@/lib/data/store";

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is not set");
    process.exit(1);
  }
  if (process.env.SEED_DEMO_CONFIRM !== "1") {
    console.error("Refusing to truncate and seed without SEED_DEMO_CONFIRM=1");
    process.exit(1);
  }

  const seededAt = new Date();
  const demo = generateDemoDb(seededAt);
  console.log(
    `Seeding demo dataset generated at ${seededAt.toISOString()} — ` +
      `${demo.profiles.length} profiles, ${demo.requests.length} requests, ${demo.events.length} movement events, ` +
      `${demo.emergencyEvents.length} emergencies`,
  );

  await withServiceTx(async (client) => {
    const started = Date.now();
    const { tables } = await seedNeonFromDemo(client, demo, DEMO_PASSWORD);
    console.log(`Inserted rows in ${Date.now() - started} ms:`);
    for (const [table, count] of Object.entries(tables)) {
      if (count > 0 || table === "emergency_events") console.log(`  ${table.padEnd(28)} ${count}`);
    }
  });

  // Verify password hashing + RLS snapshot load as the owner profile.
  const ownerProfileId = seedUuid("p-owner");
  const sessionCheck = await withServiceTx(async (client) => {
    const { rows } = await client.query<{ email: string; password_hash: string; password_salt: string }>(
      `select p.email, u.password_hash, u.password_salt
         from public.app_users u join public.profiles p on p.id = u.profile_id
        where u.profile_id = $1`,
      [ownerProfileId],
    );
    const row = rows[0];
    return row ? { email: row.email, ok: verifyPassword(DEMO_PASSWORD, row.password_salt, row.password_hash) } : null;
  });
  console.log("Owner credential check:", sessionCheck);

  const ownerSnapshot = await withUserContext(ownerProfileId, (client) => loadSnapshotFromClient(client));
  console.log(
    "Owner RLS snapshot:",
    ownerSnapshot
      ? {
          profiles: ownerSnapshot.profiles.length,
          hostels: ownerSnapshot.hostels.length,
          students: ownerSnapshot.students.length,
          requests: ownerSnapshot.requests.length,
          events: ownerSnapshot.events.length,
          emergencies: ownerSnapshot.emergencyEvents.length,
          auditLogs: ownerSnapshot.auditLogs.length,
          notifications: ownerSnapshot.notifications.length,
        }
      : "EMPTY",
  );

  // Student and warden snapshots must be scoped by RLS.
  const studentSnapshot = await withUserContext(seedUuid("p-stu-001"), (client) => loadSnapshotFromClient(client));
  const wardenSnapshot = await withUserContext(seedUuid("p-warden-1"), (client) => loadSnapshotFromClient(client));
  console.log("Student RLS snapshot:", studentSnapshot ? { profiles: studentSnapshot.profiles.length, requests: studentSnapshot.requests.length, students: studentSnapshot.students.length, audits: studentSnapshot.auditLogs.length } : "EMPTY");
  console.log("Warden RLS snapshot:", wardenSnapshot ? { profiles: wardenSnapshot.profiles.length, requests: wardenSnapshot.requests.length, students: wardenSnapshot.students.length, audits: wardenSnapshot.auditLogs.length } : "EMPTY");

  if (!ownerSnapshot || !sessionCheck?.ok) {
    console.error("Seed verification failed");
    process.exit(1);
  }
  console.log("Seed complete.");
}

main().catch((error) => {
  console.error("Seed failed:", error instanceof Error ? error.stack ?? error.message : error);
  process.exit(1);
});
