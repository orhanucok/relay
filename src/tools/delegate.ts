import { z } from "zod";
import { delegateWithFallback } from "../core/fallback.js";
import { recordTokens } from "../core/tokens.js";

export const delegateSchema = {
  task: z.string().describe("The task for the worker model to complete"),
  role: z.string().optional().describe("Optional system prompt role (e.g. 'You are a senior backend developer')"),
  skill: z.string().optional().describe("Optional skill instructions (how-to guidance)"),
  preferredModel: z.string().optional().describe("Preferred model ID (e.g. 'llama-3.3-70b-versatile')"),
  maxTokens: z.number().optional().describe("Max output tokens (defaults to model config or 4096)"),
  dryRun: z.boolean().optional().describe("If true, return synthetic output without calling any model (no API key needed)"),
};

export async function handleDelegate(args: {
  task: string;
  role?: string;
  skill?: string;
  preferredModel?: string;
  maxTokens?: number;
  dryRun?: boolean;
}): Promise<{ content: { type: "text"; text: string }[] }> {
  try {
    const result = await delegateWithFallback(args);

    recordTokens({
      provider: result.provider,
      model: result.modelUsed,
      workerTokens: result.workerTokens,
      latencyMs: result.latencyMs,
      timestamp: Date.now(),
    });

    const output = JSON.stringify({
      output: result.output,
      modelUsed: result.modelUsed,
      provider: result.provider,
      latencyMs: result.latencyMs,
      workerTokens: result.workerTokens,
      fellBackFrom: result.fellBackFrom,
    }, null, 2);

    return { content: [{ type: "text", text: output }] };
  } catch (err: any) {
    return {
      content: [{
        type: "text",
        text: `Error: ${err.message}`,
      }],
    };
  }
}
