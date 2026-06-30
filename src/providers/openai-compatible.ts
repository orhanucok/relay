export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatCompletionRequest {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  max_tokens?: number;
  timeout?: number;
}

export interface ChatCompletionResponse {
  id: string;
  choices: { message: { role: string; content: string }; finish_reason: string }[];
  usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
  model: string;
}

export interface CompletionResult {
  content: string;
  modelUsed: string;
  provider: string;
  latencyMs: number;
  workerTokens: number;
}

export async function callOpenAICompatible(
  baseUrl: string,
  apiKey: string,
  request: ChatCompletionRequest,
  providerId: string,
  timeoutMs: number = 30000,
  maxTokens: number = 4096
): Promise<CompletionResult> {
  const url = `${baseUrl.replace(/\/$/, "")}/chat/completions`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const start = Date.now();
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: request.model,
        messages: request.messages,
        temperature: request.temperature ?? 0.7,
        max_tokens: request.max_tokens ?? maxTokens,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const body = await res.text();
      const err = new Error(`HTTP ${res.status}: ${body}`) as Error & { status: number; retryAfter: number | null };
      err.status = res.status;
      const retryHeader = res.headers.get("retry-after");
      err.retryAfter = retryHeader ? parseInt(retryHeader, 10) * 1000 : null;
      throw err;
    }

    const data = (await res.json()) as ChatCompletionResponse;
    const latencyMs = Date.now() - start;
    const content = data.choices?.[0]?.message?.content ?? "";
    const tokens = data.usage?.total_tokens ?? 0;

    return {
      content,
      modelUsed: data.model ?? request.model,
      provider: providerId,
      latencyMs,
      workerTokens: tokens,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function pingProvider(
  baseUrl: string,
  apiKey: string,
  timeoutMs: number = 10000
): Promise<{ ok: boolean; latencyMs: number }> {
  const start = Date.now();
  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, "")}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(timeoutMs),
    });
    return { ok: res.ok, latencyMs: Date.now() - start };
  } catch {
    return { ok: false, latencyMs: Date.now() - start };
  }
}
