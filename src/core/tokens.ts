interface TokenRecord {
  provider: string;
  model: string;
  workerTokens: number;
  latencyMs: number;
  timestamp: number;
}

const records: TokenRecord[] = [];

export function recordTokens(record: TokenRecord): void {
  records.push(record);
}

export function getTokenSummary(): {
  totalTasks: number;
  totalWorkerTokens: number;
  byProvider: Record<string, { tasks: number; tokens: number }>;
} {
  const byProvider: Record<string, { tasks: number; tokens: number }> = {};
  let totalTokens = 0;

  for (const r of records) {
    totalTokens += r.workerTokens;
    if (!byProvider[r.provider]) byProvider[r.provider] = { tasks: 0, tokens: 0 };
    byProvider[r.provider].tasks++;
    byProvider[r.provider].tokens += r.workerTokens;
  }

  // We report only what we can measure: tokens that actually ran on free
  // workers, i.e. off the user's Claude quota. We deliberately do NOT multiply
  // by a made-up "savings %". Net savings depend on the task (Claude still
  // spends tokens describing and reviewing delegated work) and fabricating a
  // number would betray the whole point of the product.
  return {
    totalTasks: records.length,
    totalWorkerTokens: totalTokens,
    byProvider,
  };
}

export function resetTokens(): void {
  records.length = 0;
}
