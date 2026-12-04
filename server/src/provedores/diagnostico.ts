const maxDetail = 400;

export function logProviderFailure(provider: string, operation: string, kind: string, secret: string,
  detail?: unknown, status?: number): void {
  const message = detail instanceof Error ? `${detail.name}: ${detail.message}` : typeof detail === 'string' ? detail : undefined;
  const safe = message && (secret ? message.replaceAll(secret, '[redigido]') : message);
  console.warn(JSON.stringify({ provider, operation, kind, status, detail: safe?.slice(0, maxDetail) }));
}

export async function providerErrorMessage(response: Response): Promise<string | undefined> {
  if (!response.headers.get('Content-Type')?.includes('application/json')) return;
  try {
    const body = await response.json();
    return typeof body?.message === 'string' ? body.message : undefined;
  } catch {
    return;
  }
}
