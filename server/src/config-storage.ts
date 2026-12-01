import { DEFAULT_CONFIG, validarConfig, type Config } from './config';
import { readStored, writeChanged, type PanelKV } from './kv';

const configKey = 'panel:config';
const encoder = new TextEncoder();

export async function isPanelAdmin(header: string | null, secret?: string): Promise<boolean> {
  const supplied = header?.match(/^Bearer (\S+)$/i)?.[1];
  if (!supplied || !secret) return false;

  const expected = encoder.encode(secret);
  const key = await crypto.subtle.importKey('raw', expected, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(supplied));
  // A verificação nativa compara MACs de 32 bytes em tempo constante.
  return crypto.subtle.verify('HMAC', key, signature, expected);
}

export async function readConfig(kv?: PanelKV): Promise<Config> {
  if (!kv) return DEFAULT_CONFIG;
  const result = validarConfig(await readStored<unknown>(kv, configKey));
  return result.ok ? result.config : DEFAULT_CONFIG;
}

export async function saveConfig(kv: PanelKV, config: Config): Promise<void> {
  await writeChanged(kv, configKey, await kv.get(configKey), config);
}
