#!/usr/bin/env node
import { delegateWithFallback } from "../src/core/fallback.js";
import { loadConfig } from "../src/providers/registry.js";
import { startHealthChecks, stopHealthChecks } from "../src/core/health.js";

async function main() {
  console.log("Loading config...");
  loadConfig();

  console.log("Running initial health check...");
  startHealthChecks(60000);

  await new Promise((r) => setTimeout(r, 3000));

  console.log("\nDelegating test task...\n");

  try {
    const result = await delegateWithFallback({
      task: "Write a TypeScript function called `fibonacci` that returns the nth Fibonacci number. Return ONLY the code, no explanation.",
      role: "You are a TypeScript expert.",
      timeoutMs: 15000,
    });

    console.log("=== Result ===");
    console.log(`Provider: ${result.provider}`);
    console.log(`Model: ${result.modelUsed}`);
    console.log(`Latency: ${result.latencyMs}ms`);
    console.log(`Worker tokens: ${result.workerTokens}`);
    if (result.fellBackFrom) console.log(`Fell back from: ${result.fellBackFrom}`);
    console.log("\n=== Output ===");
    console.log(result.output);
  } catch (err: any) {
    console.error("Delegate failed:", err.message);
  }

  stopHealthChecks();
}

main();
