export function fakeKV() {
  const values = new Map();
  const writes = [];
  return {
    writes,
    async get(key) { return values.get(key) ?? null; },
    async put(key, value) { values.set(key, value); writes.push([key, value]); },
  };
}
