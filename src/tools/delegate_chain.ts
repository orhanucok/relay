import { z } from "zod";
import { delegateWithFallback } from "../core/fallback.js";
import { recordTokens } from "../core/tokens.js";

const stepItem = z.object({
  task: z.string().describe("The task for this step. The previous step's output is prepended as context."),
  role: z.string().optional().describe("Optional system-prompt role"),
  skill: z.string().optional().describe("Optional skill instructions (how-to)"),
  preferredModel: z.string().optional().describe("Optional preferred model ID"),
  maxTokens: z.number().optional().describe("Max output tokens for this step"),
});

export const delegateChainSchema = {
  steps: z.array(stepItem).min(1).describe("Dependent steps; each step receives the previous step's output as context"),
  dryRun: z.boolean().optional().describe("If true, return synthetic output without calling any model"),
};

export async function handleDelegateChain(args: {
  steps: { task: string; role?: string; skill?: string; preferredModel?: string; maxTokens?: number }[];
  dryRun?: boolean;
}): Promise<{ content: { type: "text"; text: string }[] }> {
  const results: any[] = [];
  let previousOutput: string | null = null;

  for (let i = 0; i < args.steps.length; i++) {
    const step = args.steps[i];
    const task = previousOutput
      ? `Previous step output:\n${previousOutput}\n\n---\n\nYour task:\n${step.task}`
      : step.task;

    try {
      const result = await delegateWithFallback({
        task,
        role: step.role,
        skill: step.skill,
        preferredModel: step.preferredModel,
        maxTokens: step.maxTokens,
        dryRun: args.dryRun,
      });
      recordTokens({
        provider: result.provider,
        model: result.modelUsed,
        workerTokens: result.workerTokens,
        latencyMs: result.latencyMs,
        timestamp: Date.now(),
      });
      previousOutput = result.output;
      results.push({
        step: i + 1,
        ok: true,
        task: step.task,
        output: result.output,
        modelUsed: result.modelUsed,
        provider: result.provider,
        latencyMs: result.latencyMs,
        workerTokens: result.workerTokens,
        fellBackFrom: result.fellBackFrom,
      });
    } catch (err: any) {
      // A failed step breaks the chain — stop and report what completed, since
      // later steps depend on this output.
      results.push({ step: i + 1, ok: false, task: step.task, error: err.message });
      break;
    }
  }

  const summary = {
    totalSteps: args.steps.length,
    completed: results.filter((r) => r.ok).length,
    finalOutput: previousOutput,
    steps: results,
  };

  return { content: [{ type: "text", text: JSON.stringify(summary, null, 2) }] };
}
