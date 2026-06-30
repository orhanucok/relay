import { test } from "node:test";
import assert from "node:assert/strict";

const { recordTokens, getTokenSummary, resetTokens } = await import("../src/core/tokens.js");

test("aggregates worker tokens per provider", () => {
  resetTokens();
  recordTokens({ provider: "groq", model: "a", workerTokens: 100, latencyMs: 10, timestamp: 1 });
  recordTokens({ provider: "groq", model: "a", workerTokens: 50, latencyMs: 10, timestamp: 2 });
  recordTokens({ provider: "gemini", model: "b", workerTokens: 30, latencyMs: 10, timestamp: 3 });

  const s = getTokenSummary();
  assert.equal(s.totalTasks, 3);
  assert.equal(s.totalWorkerTokens, 180);
  assert.equal(s.byProvider.groq.tasks, 2);
  assert.equal(s.byProvider.groq.tokens, 150);
  assert.equal(s.byProvider.gemini.tokens, 30);
});

test("summary reports only measured tokens — no fabricated savings field", () => {
  resetTokens();
  recordTokens({ provider: "groq", model: "a", workerTokens: 10, latencyMs: 5, timestamp: 1 });
  const s = getTokenSummary() as Record<string, unknown>;
  // The honesty constraint: there must be no invented "savings"/"saved" metric.
  assert.equal("savings" in s, false);
  assert.equal("savedTokens" in s, false);
  assert.equal("savingsPercent" in s, false);
});

test("resetTokens clears state", () => {
  resetTokens();
  assert.equal(getTokenSummary().totalTasks, 0);
});
