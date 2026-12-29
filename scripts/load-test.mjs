#!/usr/bin/env node
/**
 * Dependency-free HTTP load test for HOSTELOS endpoints.
 *
 * Usage:
 *   node scripts/load-test.mjs [baseUrl]
 *   LOAD_PATH=/api/health LOAD_CONCURRENCY=10 LOAD_DURATION_SECONDS=10 node scripts/load-test.mjs
 *
 * Environment:
 *   LOAD_BASE_URL            base URL (default http://localhost:3000)
 *   LOAD_PATH                request path (default /api/health)
 *   LOAD_METHOD              GET | POST (default GET)
 *   LOAD_CONCURRENCY         parallel workers (default 10)
 *   LOAD_DURATION_SECONDS    test duration (default 10)
 *   LOAD_API_KEY             optional bearer key (integration API endpoints)
 *   LOAD_MAX_P95_MS          fail when p95 latency exceeds this (default 5000)
 *   LOAD_MAX_ERROR_RATE      fail when error rate exceeds this 0..1 (default 0.05)
 *
 * Example (integration API, local):
 *   LOAD_PATH=/api/v1/integration/summary LOAD_API_KEY=... node scripts/load-test.mjs http://localhost:3100
 */
import process from "node:process";

const baseUrl = (process.argv[2] || process.env.LOAD_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const path = process.env.LOAD_PATH || "/api/health";
const method = (process.env.LOAD_METHOD || "GET").toUpperCase();
const concurrency = Math.max(1, Number(process.env.LOAD_CONCURRENCY || 10));
const durationSeconds = Math.max(1, Number(process.env.LOAD_DURATION_SECONDS || 10));
const apiKey = process.env.LOAD_API_KEY || "";
const maxP95 = Number(process.env.LOAD_MAX_P95_MS || 5000);
const maxErrorRate = Number(process.env.LOAD_MAX_ERROR_RATE || 0.05);
const timeoutMs = Number(process.env.LOAD_TIMEOUT_MS || 30_000);

const headers = { accept: "application/json" };
if (apiKey) headers.authorization = `Bearer ${apiKey}`;
if (method !== "GET" && method !== "HEAD") headers["content-type"] = "application/json";

const latencies = [];
const statusCounts = new Map();
let errors = 0;
const deadline = Date.now() + durationSeconds * 1000;

async function worker() {
  while (Date.now() < deadline) {
    const started = performance.now();
    try {
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers,
        body: method === "GET" || method === "HEAD" ? undefined : "{}",
        signal: AbortSignal.timeout(timeoutMs),
      });
      await response.arrayBuffer();
      const elapsed = performance.now() - started;
      latencies.push(elapsed);
      statusCounts.set(response.status, (statusCounts.get(response.status) || 0) + 1);
      if (!response.ok) errors += 1;
    } catch {
      errors += 1;
      latencies.push(performance.now() - started);
    }
  }
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, index)];
}

console.log(`HOSTELOS load test → ${method} ${baseUrl}${path}`);
console.log(`concurrency=${concurrency} duration=${durationSeconds}s`);

const startedAt = Date.now();
await Promise.all(Array.from({ length: concurrency }, () => worker()));
const elapsedSeconds = (Date.now() - startedAt) / 1000;

latencies.sort((a, b) => a - b);
const total = latencies.length;
const errorRate = total === 0 ? 1 : errors / total;
const summary = {
  requests: total,
  durationSeconds: Number(elapsedSeconds.toFixed(2)),
  rps: Number((total / elapsedSeconds).toFixed(1)),
  errors,
  errorRate: Number((errorRate * 100).toFixed(2)),
  statusCounts: Object.fromEntries([...statusCounts.entries()].sort((a, b) => a[0] - b[0])),
  latencyMs: {
    min: Number((latencies[0] ?? 0).toFixed(1)),
    p50: Number(percentile(latencies, 50).toFixed(1)),
    p95: Number(percentile(latencies, 95).toFixed(1)),
    p99: Number(percentile(latencies, 99).toFixed(1)),
    max: Number((latencies[total - 1] ?? 0).toFixed(1)),
  },
  thresholds: { maxP95Ms: maxP95, maxErrorRate },
};
console.log(JSON.stringify(summary, null, 2));

const failures = [];
if (total === 0) failures.push("no requests completed");
if (summary.latencyMs.p95 > maxP95) failures.push(`p95 ${summary.latencyMs.p95}ms > ${maxP95}ms`);
if (errorRate > maxErrorRate) failures.push(`error rate ${summary.errorRate}% > ${(maxErrorRate * 100).toFixed(2)}%`);

if (failures.length > 0) {
  console.error(`LOAD TEST FAILED: ${failures.join("; ")}`);
  process.exit(1);
}
console.log("LOAD TEST PASSED");
