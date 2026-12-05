import { readStored, type PanelKV } from './kv';

type Provider = 'api-football';

export interface QuotaEnv { COTA_API_FOOTBALL?: string }

export function createQuota(kv: PanelKV, env?: QuotaEnv, clock: () => Date = () => new Date()) {
  const value = Number(env?.COTA_API_FOOTBALL);
  const limit = Number.isSafeInteger(value) && value > 0 ? value : 90;
  const key = (provider: Provider) => `quota:${provider}:${clock().toISOString().slice(0, 10)}`;
  let queue = Promise.resolve();

  return {
    async usedToday(provider: Provider): Promise<number> {
      return (await readStored<number>(kv, key(provider))) ?? 0;
    },
    async remaining(provider: Provider): Promise<number> {
      return Math.max(0, limit - (await readStored<number>(kv, key(provider)) ?? 0));
    },
    async podeConsultar(provider: Provider): Promise<boolean> {
      const used = await readStored<number>(kv, key(provider)) ?? 0;
      return used < limit;
    },
    registrar(provider: Provider): Promise<boolean> {
      const storageKey = key(provider);
      const reservation = queue.then(async () => {
        const used = await readStored<number>(kv, storageKey) ?? 0;
        if (used >= limit) return false;
        await kv.put(storageKey, JSON.stringify(used + 1));
        return true;
      });
      queue = reservation.then(() => undefined, () => undefined);
      return reservation;
    },
  };
}
