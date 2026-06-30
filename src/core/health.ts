import { pingProvider } from "../providers/openai-compatible.js";
import { getAllProviders, getApiKey, setHealth } from "../providers/registry.js";

let pingTimer: ReturnType<typeof setInterval> | null = null;

export async function runHealthCheck(): Promise<void> {
  const providers = getAllProviders();

  for (const [providerId, provider] of Object.entries(providers)) {
    const apiKey = getApiKey(providerId);
    if (!apiKey) {
      for (const model of provider.models) {
        setHealth(`${providerId}:${model.id}`, { status: "locked", latencyMs: null });
      }
      continue;
    }

    const result = await pingProvider(provider.baseUrl, apiKey);

    for (const model of provider.models) {
      const key = `${providerId}:${model.id}`;
      if (result.ok) {
        setHealth(key, { status: "green", latencyMs: result.latencyMs });
      } else {
        setHealth(key, { status: "yellow", latencyMs: result.latencyMs });
      }
    }
  }
}

export async function startHealthChecks(intervalMs: number = 300000): Promise<void> {
  await runHealthCheck();
  pingTimer = setInterval(runHealthCheck, intervalMs);
}

export function stopHealthChecks(): void {
  if (pingTimer) {
    clearInterval(pingTimer);
    pingTimer = null;
  }
}
