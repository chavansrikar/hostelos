/**
 * Tiny TS script runner for maintenance scripts (seed, migrations helpers).
 * jiti does not read tsconfig `paths` on its own, so we map `@/` → `src/`.
 *
 * Usage: node scripts/run-ts.mjs scripts/seed-neon.ts [args...]
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const target = process.argv[2];
if (!target) {
  console.error("Usage: node scripts/run-ts.mjs <file.ts>");
  process.exit(2);
}

const jiti = createJiti(import.meta.url, {
  alias: { "@": path.join(root, "src") },
  interopDefault: true,
  moduleCache: false,
});

await jiti.import(path.resolve(root, target));
