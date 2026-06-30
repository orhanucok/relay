# Decisions

A running log of non-obvious choices made while building Relay. One line each.

## Architecture / scope

- Built v1 **on top of the verified Phase 0 core** rather than rebuilding from
  scratch — the adapter, registry, select, fallback, health, and tokens modules
  were already working and MCP-verified, so they were extended, not replaced.
- Single generic OpenAI-compatible adapter for all providers (Groq, Gemini,
  OpenRouter, Cerebras, DeepSeek, Mistral) — one code path, smaller error surface.
- MCP entry point is `dist/src/index.js` (not `dist/index.js`) because `rootDir`
  is the repo root, so `src/` is preserved under `dist/`.

## Providers

- v1 ships Groq + Gemini + OpenRouter as primary free providers. Cerebras,
  DeepSeek, and Mistral are defined in `relay.config.json` but stay **locked**
  until their API key is set — "ready in config" per spec.
- Provider endpoints taken from the spec's reference list; Groq/Gemini were
  already verified in Phase 0. All use the standard `/chat/completions` shape.

## Benchmarks

- Power scores live **inline in `relay.config.json`**, not a separate
  `src/data/benchmark.json`. The spec listed a separate file, but keeping a
  single data-driven source avoids two files drifting out of sync. The goal
  ("update scores without touching code") is met — edit the JSON.

## Delegation tools

- `delegate_parallel` runs tasks through a bounded concurrency pool
  (`delegate.maxConcurrent`, default 4) so one call can't hammer a provider's
  rate limit. Failures are isolated per task (`allSettled`-style), not fatal.
- `delegate_chain` feeds each step's output into the next as prepended context.
  A failed step breaks the chain and reporting stops there, since later steps
  depend on the missing output.

## Reliability

- Circuit breaker: a 429/5xx/network error opens the breaker
  (`cooldownUntil = now + 60s`, or `retry-after` for 429). Selection skips a
  cooling-down model; once the window passes the breaker is half-open and the
  model is retried with a score penalty.

## Dry-run / testing

- `dryRun` (flag on the tools, or `RELAY_DRY_RUN=1`) short-circuits to a clearly
  labeled synthetic response with **no network call and no key** — makes the
  whole pipeline testable offline. Mock output is explicitly marked so it can
  never be mistaken for a real answer.
- Unit tests use Node's built-in `node:test` runner — no extra test dependency.
  Tests are network-free (config load, selection, circuit breaker, token
  aggregation, dry-run, concurrency pool).

## Honesty constraint (hard rule, do not violate)

- The session summary reports **only measured worker tokens** that ran off the
  user's Claude quota. It deliberately reports **no fabricated savings
  percentage** — net savings are task-dependent and left unquantified. This is
  enforced by a unit test (`tokens.test.ts`).
- Health signals are honest: models show `unknown` until pinged and `locked`
  when no key is present — never an optimistic green.

## CLI

- `relay add-api <provider> <key>` writes the key into `.env` and **never echoes
  the key** back to the terminal.
- `relay agents` / `relay skills` list the actual `.md` files (name + first line)
  from the `agents/` and `skills/` directories.
