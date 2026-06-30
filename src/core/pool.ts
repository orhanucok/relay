// Run async tasks with a bounded concurrency limit. Prevents a single
// delegate_parallel call from firing dozens of requests at one provider and
// tripping its rate limit. Results are returned in input order.
export async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  const max = Math.max(1, Math.min(limit, items.length || 1));
  let next = 0;

  async function runner(): Promise<void> {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      results[i] = await worker(items[i], i);
    }
  }

  const runners = Array.from({ length: max }, () => runner());
  await Promise.all(runners);
  return results;
}
