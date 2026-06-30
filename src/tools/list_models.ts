import { getAllProviders, getHealth, getApiKey } from "../providers/registry.js";

export async function handleListModels(): Promise<{ content: { type: "text"; text: string }[] }> {
  const providers = getAllProviders();
  const models: any[] = [];

  for (const [providerId, provider] of Object.entries(providers)) {
    const hasKey = !!getApiKey(providerId);
    for (const model of provider.models) {
      const key = `${providerId}:${model.id}`;
      const health = getHealth(key);
      models.push({
        id: model.id,
        name: model.name,
        provider: provider.name,
        providerId,
        contextWindow: model.contextWindow,
        hasApiKey: hasKey,
        status: health?.status ?? "unknown",
        latencyMs: health?.latencyMs,
        power: Math.round(((model.benchmark.coding + model.benchmark.logic + model.benchmark.instruction) / 3) * 100),
      });
    }
  }

  models.sort((a, b) => {
    const order: Record<string, number> = { green: 0, yellow: 1, red: 2, locked: 3, unknown: 4 };
    const sa = order[a.status] ?? 4;
    const sb = order[b.status] ?? 4;
    if (sa !== sb) return sa - sb;
    return b.power - a.power;
  });

  return {
    content: [{ type: "text", text: JSON.stringify(models, null, 2) }],
  };
}
