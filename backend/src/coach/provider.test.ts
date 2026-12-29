import { describe, expect, it, vi } from 'vitest';
import { chatCompletionsProvider } from './provider.js';
import { readJson, tidyText } from './schemas.js';

const request = {
  system: 'rules',
  messages: [{ role: 'user' as const, content: 'hello' }],
  json: true,
  maxTokens: 100,
};
const provider = (fetchImpl: typeof fetch, apiKey = 'secret-key') =>
  chatCompletionsProvider({
    baseUrl: 'https://ai.example/v1/',
    model: 'small',
    apiKey,
    fetch: fetchImpl,
  });
const answer = (body: unknown, status = 200) =>
  vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));

describe('the provider adapter', () => {
  it('sends the common chat completions format', async () => {
    const call = answer({ choices: [{ message: { content: ' {"a":1} ' } }] });
    expect(await provider(call).complete(request)).toBe('{"a":1}');
    const [url, options] = call.mock.calls[0]!;
    expect(url).toBe('https://ai.example/v1/chat/completions');
    expect(options?.headers).toMatchObject({ Authorization: 'Bearer secret-key' });
    expect(JSON.parse(String(options?.body))).toMatchObject({
      model: 'small',
      messages: [
        { role: 'system', content: 'rules' },
        { role: 'user', content: 'hello' },
      ],
      response_format: { type: 'json_object' },
    });
  });

  it('needs no key for a self-hosted model', async () => {
    const call = answer({ choices: [{ message: { content: 'ok' } }] });
    await provider(call, '').complete({ ...request, json: false });
    const options = call.mock.calls[0]![1];
    expect(options?.headers).not.toHaveProperty('Authorization');
    expect(JSON.parse(String(options?.body))).not.toHaveProperty('response_format');
  });

  it('names the kind of failure without repeating any text', async () => {
    const reasonOf = (call: typeof fetch) =>
      provider(call)
        .complete(request)
        .catch((error: { reason: string; message: string }) => {
          expect(error.message).not.toMatch(/hello|rules|secret/);
          return error.reason;
        });
    expect(await reasonOf(answer({ error: 'hello rules secret-key' }, 429))).toBe('http_429');
    expect(await reasonOf(answer({ choices: [] }))).toBe('empty');
    expect(
      await reasonOf(async () => {
        throw new TypeError('fetch failed');
      }),
    ).toBe('network');
    expect(
      await reasonOf(async () => {
        throw new DOMException('hello', 'TimeoutError');
      }),
    ).toBe('timeout');
  });
});

describe('reading answers', () => {
  it('finds JSON inside a fence or a sentence', () => {
    expect(readJson('```json\n{"a": {"b": 2}}\n```')).toEqual({ a: { b: 2 } });
    expect(readJson('Here you go: {"a":1} Enjoy!')).toEqual({ a: 1 });
    expect(readJson('no json')).toBeNull();
    expect(readJson('{broken}')).toBeNull();
  });
  it('replaces long dashes and keeps number ranges readable', () => {
    expect(tidyText('Aim for 8\u201312 reps \u2014 no more')).toBe('Aim for 8 to 12 reps, no more');
  });
});
