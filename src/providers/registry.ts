import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export interface ModelBenchmark {
  coding: number;
  logic: number;
  instruction: number;
}

export interface ModelEntry {
  id: string;
  name: string;
  contextWindow: number;
  maxTokens?: number;
  benchmark: ModelBenchmark;
}

export interface ProviderEntry {
  name: string;
  baseUrl: string;
  apiKeyEnv: string;
  models: ModelEntry[];
}

export type HealthStatus = "green" | "yellow" | "red" | "locked" | "unknown";

export interface ModelHealth {
  modelId: string;
  provider: string;
  status: HealthStatus;
  latencyMs: number | null;
  lastChecked: number;
  retryAfter: number | null;
  // Circuit breaker: while Date.now() < cooldownUntil, selection skips this
  // model. After it expires the breaker is half-open and the model is retryable.
  cooldownUntil?: number;
}

interface Config {
  providers: Record<string, ProviderEntry>;
  health: { pingIntervalMs: number; timeoutMs: number };
  delegate: {
    defaultTimeoutMs: number;
    defaultMaxTokens?: number;
    maxRetries: number;
    maxConcurrent?: number;
  };
}

let config: Config | null = null;
const healthMap = new Map<string, ModelHealth>();

let envLoaded = false;

// Resolve the Relay package root independently of the current working directory.
// When Relay runs as an MCP server, cwd is the user's project dir, not ours —
// so we walk up from this module's location to find relay.config.json.
function findPackageRoot(): string {
  const override = process.env.RELAY_HOME;
  if (override && existsSync(join(override, "relay.config.json"))) return override;

  let dir = dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 8; i++) {
    if (existsSync(join(dir, "relay.config.json"))) return dir;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}

// Manual .env parser — fallback when process.loadEnvFile is unavailable
// (Node < 20.12) or when the built-in throws. Handles KEY=value, quotes,
// comments, and blank lines.
function parseEnvFile(filePath: string): void {
  let content: string;
  try {
    content = readFileSync(filePath, "utf-8");
  } catch {
    return;
  }
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let value = trimmed.slice(eqIdx + 1).trim();
    // Strip surrounding quotes
    if ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    // Don't overwrite already-set env vars (e.g. from MCP client)
    if (!process.env[key] && value) {
      process.env[key] = value;
    }
  }
}

// Load API keys from <root>/.env. If absent (e.g. keys come from the MCP client's
// env block instead), this is a silent no-op. Falls back to manual parsing when
// process.loadEnvFile is unavailable (Node < 20.12).
function loadEnvOnce(root: string): void {
  if (envLoaded) return;
  envLoaded = true;
  const envPath = join(root, ".env");
  if (!existsSync(envPath)) return;

  // Try the built-in first (Node >= 20.12), fall back to manual parser.
  if (typeof process.loadEnvFile === "function") {
    try {
      process.loadEnvFile(envPath);
      return;
    } catch {
      // malformed .env — fall through to manual parser
    }
  }
  parseEnvFile(envPath);
}

export function loadConfig(): Config {
  if (config) return config;
  const root = findPackageRoot();
  loadEnvOnce(root);
  const configPath = join(root, "relay.config.json");
  config = JSON.parse(readFileSync(configPath, "utf-8")) as Config;
  for (const [providerId, provider] of Object.entries(config.providers)) {
    for (const model of provider.models) {
      const key = `${providerId}:${model.id}`;
      if (!healthMap.has(key)) {
        healthMap.set(key, {
          modelId: model.id,
          provider: providerId,
          status: "unknown",
          latencyMs: null,
          lastChecked: 0,
          retryAfter: null,
        });
      }
    }
  }

  // Warn about missing API keys on first load (stderr so it doesn't pollute
  // MCP JSON-RPC on stdout).
  const missing: string[] = [];
  for (const [id, provider] of Object.entries(config.providers)) {
    if (!process.env[provider.apiKeyEnv]) missing.push(`${provider.apiKeyEnv} (${id})`);
  }
  if (missing.length === Object.keys(config.providers).length) {
    process.stderr.write(
      `\n⚠️  Relay: No API keys found. Run "relay init" or set keys in .env\n` +
      `   Missing: ${missing.join(", ")}\n` +
      `   Dry-run mode is available: set RELAY_DRY_RUN=1 or pass dryRun:true\n\n`
    );
  }

  return config;
}

export function getProvider(id: string): ProviderEntry | undefined {
  return loadConfig().providers[id];
}

export function getAllProviders(): Record<string, ProviderEntry> {
  return loadConfig().providers;
}

export function getApiKey(providerId: string): string | null {
  const provider = getProvider(providerId);
  if (!provider) return null;
  return process.env[provider.apiKeyEnv] || null;
}

export function getHealth(modelKey: string): ModelHealth | undefined {
  return healthMap.get(modelKey);
}

export function setHealth(modelKey: string, health: Partial<ModelHealth>) {
  const existing = healthMap.get(modelKey);
  if (existing) {
    Object.assign(existing, health, { lastChecked: Date.now() });
  }
}

export function getConfig(): Config {
  return loadConfig();
}

export function getPackageRoot(): string {
  return findPackageRoot();
}
