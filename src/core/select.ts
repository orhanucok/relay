import { getAllProviders, getApiKey, getHealth, type ProviderEntry, type ModelEntry, type ModelHealth } from "../providers/registry.js";

export interface SelectableModel {
  providerId: string;
  provider: ProviderEntry;
  model: ModelEntry;
  score: number;
}

function powerScore(model: ModelEntry): number {
  const b = model.benchmark;
  return (b.coding + b.logic + b.instruction) / 3;
}

// A model is selectable unless it has no key, is locked, or its circuit breaker
// is still open (cooling down). A red/yellow model whose cooldown has expired is
// "half-open" and may be retried (the caller applies a score penalty).
function isCoolingDown(health: ModelHealth | undefined): boolean {
  if (!health) return false;
  if (health.status !== "red" && health.status !== "yellow") return false;
  if (health.cooldownUntil == null) return health.status === "red";
  return Date.now() < health.cooldownUntil;
}

export function selectModel(preferredModel?: string): SelectableModel | null {
  const providers = getAllProviders();
  const candidates: SelectableModel[] = [];

  for (const [providerId, provider] of Object.entries(providers)) {
    const apiKey = getApiKey(providerId);
    if (!apiKey) continue;

    for (const model of provider.models) {
      const key = `${providerId}:${model.id}`;
      const health = getHealth(key);

      if (health?.status === "locked") continue;
      if (isCoolingDown(health)) continue;

      if (preferredModel && model.id === preferredModel) {
        return { providerId, provider, model, score: 999 };
      }

      const ps = powerScore(model);
      let score = ps;
      if (health?.status === "yellow" || health?.status === "red") score *= 0.5;

      candidates.push({ providerId, provider, model, score });
    }
  }

  if (preferredModel && candidates.length === 0) {
    for (const [providerId, provider] of Object.entries(providers)) {
      for (const model of provider.models) {
        if (model.id === preferredModel) {
          return { providerId, provider, model, score: 0 };
        }
      }
    }
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => b.score - a.score);
  return candidates[0];
}

export function selectNextModel(exclude: string[]): SelectableModel | null {
  const providers = getAllProviders();
  const candidates: SelectableModel[] = [];

  for (const [providerId, provider] of Object.entries(providers)) {
    const apiKey = getApiKey(providerId);
    if (!apiKey) continue;

    for (const model of provider.models) {
      const key = `${providerId}:${model.id}`;
      if (exclude.includes(key)) continue;

      const health = getHealth(key);
      if (health?.status === "locked") continue;
      if (isCoolingDown(health)) continue;

      const ps = powerScore(model);
      let score = ps;
      if (health?.status === "yellow" || health?.status === "red") score *= 0.5;
      candidates.push({ providerId, provider, model, score });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0];
}
