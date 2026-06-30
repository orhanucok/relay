import { z } from "zod";
import { delegateWithFallback } from "../core/fallback.js";
import { recordTokens } from "../core/tokens.js";
import { runWithConcurrency } from "../core/pool.js";
import { getConfig } from "../providers/registry.js";

const taskItem = z.object({
  task: z.string().describe("The task for the worker model to complete"),
  role: z.string().optional().describe("Optional system-prompt role"),
  skill: z.string().optional().describe("Optional skill instructions (how-to)"),
  preferredModel: z.string().optional().describe("Optional preferred model ID"),
  maxTokens: z.number().optional().describe("Max output tokens for this task"),
});

export const delegateParallelSchema = {
  tasks: z.array(taskItem).min(1).describe("Independent tasks to run in parallel"),
  dryRun: z.boolean().optional().describe("If true, return synthetic output without calling any model"),
};

export async function handleDelegateParallel(args: {
  tasks: { task: string; role?: string; skill?: string; preferredModel?: string; maxTokens?: number }[];
  dryRun?: boolean;
}): Promise<{ content: { type: "text"; text: string }[] }> {
  const maxConcurrent = getConfig().delegate.maxConcurrent ?? 4;

  const results = await runWithConcurrency(args.tasks, maxConcurrent, async (item) => {
    try {
      const result = await delegateWithFallback({ ...item, dryRun: args.dryRun });
      recordTokens({
        provider: result.provider,
        model: result.modelUsed,
        workerTokens: result.workerTokens,
        latencyMs: result.latencyMs,
        timestamp: Date.now(),
      });
      return {
        ok: true as const,
        task: item.task,
        output: result.output,
        modelUsed: result.modelUsed,
        provider: result.provider,
        latencyMs: result.latencyMs,
        workerTokens: result.workerTokens,
        fellBackFrom: result.fellBackFrom,
      };
    } catch (err: any) {
      return { ok: false as const, task: item.task, error: err.message };
    }
  });

  const summary = {
    total: results.length,
    succeeded: results.filter((r) => r.ok).length,
    failed: results.filter((r) => !r.ok).length,
    results,
  };

  return { content: [{ type: "text", text: JSON.stringify(summary, null, 2) }] };
}
