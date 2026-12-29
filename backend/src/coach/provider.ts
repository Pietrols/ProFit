// One door to the AI provider. Everything else in the coach talks to this small interface, so
// tests use a fake and switching provider is a change of settings, not code.

export type ChatMessage = { role: 'user' | 'assistant'; content: string };
export type CoachRequest = {
  system: string;
  messages: ChatMessage[];
  json: boolean;
  maxTokens: number;
};
export type CoachProvider = { complete(request: CoachRequest): Promise<string> };

// Says what kind of failure it was, never what was sent or received: both hold personal data.
export class ProviderError extends Error {
  constructor(readonly reason: 'timeout' | 'network' | 'empty' | `http_${number}`) {
    super(`The AI provider failed: ${reason}`);
    this.name = 'ProviderError';
  }
}

type Options = {
  baseUrl: string;
  model: string;
  apiKey: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
};

export function chatCompletionsProvider(options: Options): CoachProvider {
  const { baseUrl, model, apiKey, fetch: doFetch = fetch, timeoutMs = 45_000 } = options;
  const url = `${baseUrl.replace(/\/+$/, '')}/chat/completions`;
  return {
    async complete({ system, messages, json, maxTokens }) {
      let response: Response;
      try {
        response = await doFetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
          },
          body: JSON.stringify({
            model,
            messages: [{ role: 'system', content: system }, ...messages],
            max_tokens: maxTokens,
            temperature: 0.4,
            ...(json ? { response_format: { type: 'json_object' } } : {}),
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (error) {
        throw new ProviderError(
          (error as Error | null)?.name === 'TimeoutError' ? 'timeout' : 'network',
        );
      }
      if (!response.ok) {
        await response.body?.cancel().catch(() => undefined);
        throw new ProviderError(`http_${response.status}`);
      }
      const text = readContent(await response.json().catch(() => null));
      if (!text) throw new ProviderError('empty');
      return text;
    },
  };
}

function readContent(body: unknown): string | null {
  const choices = (body as { choices?: unknown } | null)?.choices;
  const first = Array.isArray(choices) ? (choices[0] as unknown) : null;
  const content = (first as { message?: { content?: unknown } } | null)?.message?.content;
  return typeof content === 'string' && content.trim() ? content.trim() : null;
}
