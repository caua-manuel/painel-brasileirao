import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { assertSafeFixture, UnsafeFixtureError } from '../scripts/fixture-safety.mjs';

const directory = fileURLToPath(new URL('../../docs/fixtures/', import.meta.url));

test('nenhuma fixture contém chave ou cabeçalho de autenticação', async () => {
  const names = await readdir(directory, { recursive: true });
  for (const name of names.filter(name => name.toLowerCase().endsWith('.json'))) {
    const text = await readFile(join(directory, name), 'utf8');
    try {
      assertSafeFixture(text);
      assertSafeFixture(JSON.parse(text));
    } catch (error) {
      const problem = error instanceof UnsafeFixtureError ? 'possível credencial' : 'JSON inválido';
      throw new Error(`${name}: ${problem}`);
    }
  }
});

test.each([
  ['chave hexadecimal em campo aninhado', { response: [{ note: 'f00dbabe'.repeat(4) }] }],
  ['cabeçalho em objeto', { headers: { 'X-Auth-Token': null } }],
  ['cabeçalho em tupla', [['x-apisports-key', null]]],
  ['cabeçalho em texto', { note: 'Authorization: [redigido]' }],
])('a varredura rejeita %s', (_name, value) => {
  expect(() => assertSafeFixture(value)).toThrow(UnsafeFixtureError);
});
