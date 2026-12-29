// One JSON value kept on this phone, checked when it is read. Anything missing or unreadable
// falls back to the default, so a bad save can never stop a screen from opening.

type KeyValue = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};

export type JsonSetting<T> = { read(): Promise<T>; write(value: T): Promise<void> };

export function jsonSetting<T>(
  store: KeyValue,
  key: string,
  fallback: T,
  check: (value: unknown) => value is T,
): JsonSetting<T> {
  return {
    async read() {
      const raw = await store.getItem(key);
      if (raw === null) return fallback;
      try {
        const value: unknown = JSON.parse(raw);
        return check(value) ? value : fallback;
      } catch {
        return fallback;
      }
    },
    async write(value) {
      if (!check(value)) throw new Error('This setting cannot be saved.');
      await store.setItem(key, JSON.stringify(value));
    },
  };
}
