const brasileiraoExceptions: [RegExp, string][] = [
  [/^(ATHLETICO|ATLETICO PARANAENSE|PARANAENSE)\b/, 'CAP'], // CA Paranaense no provedor
  [/^(ATLETICO (MINEIRO|MG)|MINEIRO)\b/, 'CAM'], // CA Mineiro no provedor
  [/^CORINTHIANS\b/, 'COR'], // Reserva COR para o Corinthians na colisão do provedor
  [/^CORITIBA\b/, 'CFC'], // Coritiba Foot Ball Club
  [/^((RB|RED BULL) )?BRAGANTINO\b/, 'RBB'], // Marca e nome do clube
];

function normalizeName(name?: string, brazil = true): string {
  const words = (typeof name === 'string' ? name : '').normalize('NFD').replace(/\p{M}/gu, '')
    .toUpperCase().replace(/[^A-Z]+/g, ' ').trim();
  return brazil ? words.replace(/^(?:(?:AFC|CA|CR|EC|FC|SC|SE) |CLUBE (?:DE |DO |DA )?)+/, '') : words;
}

export function competitionAbbreviations(competition: string, provider: 'fd' | 'af', values: unknown[]) {
  const teams = new Map<number, { id: number; name?: string; tla?: string }>();
  for (const value of values) {
    if (value && typeof value === 'object' && 'id' in value && Number.isSafeInteger(value.id)) {
      const team = value as { id: number; name?: string; tla?: string };
      teams.set(team.id, team);
    }
  }
  const codes = new Map<number, string>();
  const used = new Set<string>();
  const ordered = [...teams.values()].sort((a, b) => a.id - b.id);
  const brazil = competition === 'brasileirao';

  if (brazil) {
    for (const team of ordered) {
      const name = normalizeName(team.name);
      const exception = brasileiraoExceptions.find(([pattern]) => pattern.test(name))?.[1];
      if (exception && !used.has(exception)) {
        codes.set(team.id, exception);
        used.add(exception);
      }
    }
  }
  for (const team of ordered) {
    if (codes.has(team.id)) continue;
    const letters = normalizeName(team.name, brazil).replaceAll(' ', '');
    const supplied = provider === 'fd' && typeof team.tla === 'string' && /^[A-Z]{3}$/.test(team.tla) ? team.tla : undefined;
    // No Brasileirão, o início do nome conhecido tem prioridade. "São" faz parte do nome.
    const preferred = brazil && letters ? letters : supplied ?? letters;
    const base = preferred.slice(0, 3).padEnd(3, 'X');
    let code = base;
    for (let offset = 0; used.has(code); offset++) {
      const index = (team.id + offset) % (26 * 26);
      code = base[0] + String.fromCharCode(65 + Math.floor(index / 26), 65 + index % 26);
      if (offset >= 26 * 26) throw new Error('Não há sigla disponível.');
    }
    used.add(code);
    codes.set(team.id, code);
  }
  return (id: number) => {
    const code = codes.get(id);
    if (!code) throw new Error(`Time sem sigla (ID ${id}).`);
    return code;
  };
}
