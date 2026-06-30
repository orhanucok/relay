import type { DelegateOptions, DelegateResult } from "./fallback.js";

// Rough token estimate (~4 chars/token) used only for the mock path so the
// session summary has a plausible, clearly-synthetic number. Real delegations
// always report the provider's measured token count instead.
function estimateTokens(text: string): number {
  return Math.max(1, Math.round(text.length / 4));
}

// Dry-run path: returns a deterministic, clearly-labeled stub without any
// network call or API key. Lets the whole pipeline (delegate / parallel /
// chain) be exercised offline. The output is explicitly marked as mock so it
// can never be mistaken for a real model answer.
export function mockDelegate(options: DelegateOptions): DelegateResult {
  const { task, role, skill } = options;

  const parts: string[] = [];
  parts.push("[RELAY DRY-RUN — no model was called]");
  if (role) parts.push(`Role: ${role.split("\n")[0]}`);
  if (skill) parts.push(`Skill applied: ${skill.split("\n")[0]}`);
  parts.push(`Task received: ${task}`);
  parts.push("");
  parts.push("This is a synthetic response. Set a real API key and remove dryRun to call a live worker.");

  const output = parts.join("\n");
  const workerTokens = estimateTokens(task) + estimateTokens(output);

  return {
    output,
    modelUsed: "mock-model",
    provider: "mock",
    latencyMs: 0,
    workerTokens,
    fellBackFrom: undefined,
  };
}

export function isDryRun(optionFlag?: boolean): boolean {
  return optionFlag === true || process.env.RELAY_DRY_RUN === "1";
}
