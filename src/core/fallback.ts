import { callOpenAICompatible, type ChatMessage, type CompletionResult } from "../providers/openai-compatible.js";
import { getApiKey, setHealth, getConfig } from "../providers/registry.js";
import { selectModel, selectNextModel, type SelectableModel } from "./select.js";
import { mockDelegate, isDryRun } from "./mock.js";

const MAX_RETRIES = 1;

// How long a model stays in the open ("red") circuit-breaker state before
// selection will try it again. Health pings may clear it sooner.
const CIRCUIT_COOLDOWN_MS = 60_000;

export interface DelegateOptions {
  task: string;
  role?: string;
  skill?: string;
  preferredModel?: string;
  timeoutMs?: number;
  maxTokens?: number;
  dryRun?: boolean;
}

export interface DelegateResult {
  output: string;
  modelUsed: string;
  provider: string;
  latencyMs: number;
  workerTokens: number;
  fellBackFrom?: string;
}

export async function delegateWithFallback(options: DelegateOptions): Promise<DelegateResult> {
  if (isDryRun(options.dryRun)) {
    return mockDelegate(options);
  }

  const { task, role, skill, preferredModel, timeoutMs = 30000 } = options;
  const config = getConfig();

  let systemPrompt = "";
  if (role) systemPrompt += role + "\n";
  if (skill) systemPrompt += "\n" + skill;

  const messages: ChatMessage[] = [];
  if (systemPrompt.trim()) messages.push({ role: "system", content: systemPrompt.trim() });
  messages.push({ role: "user", content: task });

  const excludeKeys: string[] = [];
  const errors: string[] = [];
  let current: SelectableModel | null = preferredModel
    ? selectModel(preferredModel)
    : selectModel();

  if (!current) {
    throw new Error(
      "NO_MODELS_AVAILABLE: No healthy models available. " +
      "Check that at least one API key is set in .env — run \"relay doctor\" to diagnose."
    );
  }

  let fellBackFrom: string | undefined;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    if (!current) {
      if (attempt === 0) {
        fellBackFrom = "none";
      }
      break;
    }

    const key = `${current.providerId}:${current.model.id}`;
    const apiKey = getApiKey(current.providerId);
    if (!apiKey) {
      errors.push(`${key}: no API key`);
      excludeKeys.push(key);
      current = selectNextModel(excludeKeys);
      if (!fellBackFrom) fellBackFrom = "no-api-key";
      continue;
    }

    // Resolve maxTokens: explicit option > model config > global config > 4096
    const resolvedMaxTokens = options.maxTokens
      ?? current.model.maxTokens
      ?? config.delegate.defaultMaxTokens
      ?? 4096;

    try {
      const result = await callOpenAICompatible(
        current.provider.baseUrl,
        apiKey,
        { model: current.model.id, messages },
        current.providerId,
        timeoutMs,
        resolvedMaxTokens
      );

      setHealth(key, { status: "green", latencyMs: result.latencyMs });

      return {
        output: result.content,
        modelUsed: result.modelUsed,
        provider: result.provider,
        latencyMs: result.latencyMs,
        workerTokens: result.workerTokens,
        fellBackFrom,
      };
    } catch (err: any) {
      const status = err.status as number | undefined;
      const retryAfter = err.retryAfter as number | null;
      const reason = status ? `HTTP ${status}` : (err.message?.slice(0, 80) || "unknown error");
      errors.push(`${key}: ${reason}`);

      if (status === 429) {
        // Rate limited: respect retry-after, and open the breaker for at least
        // that long so selection skips this model until the window passes.
        setHealth(key, {
          status: "yellow",
          retryAfter,
          latencyMs: null,
          cooldownUntil: Date.now() + (retryAfter ?? CIRCUIT_COOLDOWN_MS),
        });
      } else {
        // 5xx / network / other: trip the circuit breaker.
        setHealth(key, {
          status: "red",
          latencyMs: null,
          cooldownUntil: Date.now() + CIRCUIT_COOLDOWN_MS,
        });
      }

      excludeKeys.push(key);
      if (!fellBackFrom) fellBackFrom = current.model.id;
      current = selectNextModel(excludeKeys);
    }
  }

  if (!fellBackFrom) fellBackFrom = "none";
  throw new Error(
    `ALL_MODELS_EXHAUSTED: All models failed.\n` +
    errors.map((e) => `  • ${e}`).join("\n") +
    `\nRun "relay doctor" to check provider health.`
  );
}
