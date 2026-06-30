import { test } from "node:test";
import assert from "node:assert/strict";

// No keys at all: dry-run must still produce output, proving the pipeline is
// testable offline.
delete process.env.GROQ_API_KEY;
delete process.env.GEMINI_API_KEY;
delete process.env.RELAY_DRY_RUN;

const { delegateWithFallback } = await import("../src/core/fallback.js");

test("dryRun returns a synthetic result without any API key", async () => {
  const r = await delegateWithFallback({ task: "write a hello world", dryRun: true });
  assert.equal(r.provider, "mock");
  assert.equal(r.modelUsed, "mock-model");
  assert.ok(r.output.includes("DRY-RUN"));
  assert.ok(r.workerTokens > 0);
});

test("dryRun echoes role and skill into the synthetic output", async () => {
  const r = await delegateWithFallback({
    task: "do the thing",
    role: "You are a senior backend developer.",
    skill: "When writing code: keep it small.",
    dryRun: true,
  });
  assert.ok(r.output.includes("senior backend developer"));
  assert.ok(r.output.includes("do the thing"));
});

test("RELAY_DRY_RUN env forces dry-run even without the flag", async () => {
  process.env.RELAY_DRY_RUN = "1";
  try {
    const r = await delegateWithFallback({ task: "x" });
    assert.equal(r.provider, "mock");
  } finally {
    delete process.env.RELAY_DRY_RUN;
  }
});
