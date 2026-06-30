import { test } from "node:test";
import assert from "node:assert/strict";

// Only Groq has a key, so selection must stay within Groq's models.
process.env.GROQ_API_KEY = "test-key";
delete process.env.GEMINI_API_KEY;
delete process.env.OPENROUTER_API_KEY;
delete process.env.CEREBRAS_API_KEY;
delete process.env.DEEPSEEK_API_KEY;
delete process.env.MISTRAL_API_KEY;

const { loadConfig, setHealth } = await import("../src/providers/registry.js");
const { selectModel } = await import("../src/core/select.js");

loadConfig();

test("selects the highest-power model among keyed providers", () => {
  const picked = selectModel();
  assert.ok(picked);
  assert.equal(picked!.model.id, "llama-3.3-70b-versatile");
});

test("preferredModel overrides power ranking", () => {
  const picked = selectModel("llama-3.1-8b-instant");
  assert.ok(picked);
  assert.equal(picked!.model.id, "llama-3.1-8b-instant");
});

test("an open circuit breaker is skipped", () => {
  setHealth("groq:llama-3.3-70b-versatile", {
    status: "red",
    cooldownUntil: Date.now() + 60_000,
    latencyMs: null,
  });
  const picked = selectModel();
  assert.ok(picked);
  assert.equal(picked!.model.id, "llama-3.1-8b-instant", "falls back to the 8b model");
});

test("a model with no key is never selected", () => {
  // Gemini has no key in this process; it must never be returned.
  const picked = selectModel();
  assert.ok(picked);
  assert.equal(picked!.providerId, "groq");
});
