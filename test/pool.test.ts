import { test } from "node:test";
import assert from "node:assert/strict";

const { runWithConcurrency } = await import("../src/core/pool.js");

test("preserves input order in results", async () => {
  const out = await runWithConcurrency([1, 2, 3, 4], 2, async (n) => n * 10);
  assert.deepEqual(out, [10, 20, 30, 40]);
});

test("never exceeds the concurrency limit", async () => {
  let active = 0;
  let peak = 0;
  await runWithConcurrency(Array.from({ length: 10 }, (_, i) => i), 3, async (n) => {
    active++;
    peak = Math.max(peak, active);
    await new Promise((r) => setTimeout(r, 5));
    active--;
    return n;
  });
  assert.ok(peak <= 3, `peak concurrency ${peak} should be <= 3`);
});

test("handles an empty list", async () => {
  const out = await runWithConcurrency([], 4, async (n) => n);
  assert.deepEqual(out, []);
});
