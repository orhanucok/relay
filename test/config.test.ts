import { test } from "node:test";
import assert from "node:assert/strict";

process.env.GROQ_API_KEY = "test-key";
delete process.env.GEMINI_API_KEY;

const { loadConfig, getApiKey, getAllProviders } = await import("../src/providers/registry.js");

test("loadConfig returns the configured providers", () => {
  const cfg = loadConfig();
  assert.ok(cfg.providers.groq, "groq provider present");
  assert.ok(cfg.providers.gemini, "gemini provider present");
  assert.ok(cfg.providers.openrouter, "openrouter provider present");
});

test("getApiKey reads from the environment", () => {
  assert.equal(getApiKey("groq"), "test-key");
  assert.equal(getApiKey("gemini"), null);
  assert.equal(getApiKey("nonexistent"), null);
});

test("maxConcurrent default is present", () => {
  const cfg = loadConfig();
  assert.ok((cfg.delegate.maxConcurrent ?? 0) >= 1);
});

test("every provider has a baseUrl and apiKeyEnv", () => {
  for (const [id, p] of Object.entries(getAllProviders())) {
    assert.ok(p.baseUrl, `${id} has baseUrl`);
    assert.ok(p.apiKeyEnv, `${id} has apiKeyEnv`);
    assert.ok(p.models.length > 0, `${id} has models`);
  }
});
