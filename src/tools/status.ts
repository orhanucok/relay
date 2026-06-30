import { getAllProviders, getHealth, getApiKey } from "../providers/registry.js";
import { getTokenSummary } from "../core/tokens.js";

const STATUS_ICONS: Record<string, string> = {
  green: "🟢",
  yellow: "🟡",
  red: "🔴",
  locked: "🔒",
  unknown: "⚪",
};

export async function handleStatus(): Promise<{ content: { type: "text"; text: string }[] }> {
  const providers = getAllProviders();
  const lines: string[] = [];

  lines.push("=== Relay Status ===\n");

  for (const [providerId, provider] of Object.entries(providers)) {
    const hasKey = !!getApiKey(providerId);
    lines.push(`[${provider.name}] ${hasKey ? "API key loaded" : "NO API KEY"}`);

    for (const model of provider.models) {
      const key = `${providerId}:${model.id}`;
      const health = getHealth(key);
      const icon = STATUS_ICONS[health?.status ?? "unknown"] ?? "⚪";
      const latency = health?.latencyMs ? `${health.latencyMs}ms` : "n/a";
      const power = Math.round(((model.benchmark.coding + model.benchmark.logic + model.benchmark.instruction) / 3) * 100);
      lines.push(`  ${icon} ${model.name} — power: ${power} — latency: ${latency}`);
    }
    lines.push("");
  }

  const summary = getTokenSummary();
  lines.push("--- Session Summary ---");
  lines.push(`Tasks delegated: ${summary.totalTasks}`);
  lines.push(`Tokens run on free workers: ${summary.totalWorkerTokens} (off your Claude quota)`);
  lines.push(`Net Claude savings are task-dependent — Relay does not fabricate a number.`);

  if (Object.keys(summary.byProvider).length > 0) {
    lines.push("\nBy provider:");
    for (const [provider, data] of Object.entries(summary.byProvider)) {
      lines.push(`  ${provider}: ${data.tasks} tasks, ${data.tokens} tokens`);
    }
  }

  return {
    content: [{ type: "text", text: lines.join("\n") }],
  };
}
