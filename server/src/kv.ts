export interface PanelKV {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

export function parseStored<T>(value: string | null): T | undefined {
  if (value === null) return undefined;
  try {
    return JSON.parse(value) as T;
  } catch {
    return undefined;
  }
}

export async function readStored<T>(kv: PanelKV, key: string): Promise<T | undefined> {
  return parseStored<T>(await kv.get(key));
}

export async function writeChanged<T>(kv: PanelKV, key: string, previous: string | null, value: T): Promise<void> {
  const next = JSON.stringify(value);
  if (next !== previous) await kv.put(key, next);
}
