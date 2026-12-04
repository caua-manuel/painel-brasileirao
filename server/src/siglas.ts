const abbreviations = new Map<number, string>([
  [1765, 'FLU'], [1766, 'CAM'], [1767, 'FBP'], [1768, 'CAP'], [1769, 'PAL'],
  [1770, 'BOT'], [1771, 'CRU'], [1772, 'CHA'], [1776, 'PAU'], [1777, 'BAH'],
  [1779, 'COR'], [1780, 'VAS'], [1782, 'VIT'], [1783, 'FLA'], [4286, 'RBB'],
  [4287, 'CRE'], [4364, 'MIR'], [6684, 'SCI'], [6685, 'SAN'],
  // Ambos recebem COR do provedor. Corinthians mantém COR e Coritiba usa sua sigla oficial.
  [4241, 'CFC'],
]);

export function teamAbbreviation(id: number): string {
  const abbreviation = abbreviations.get(id);
  if (!abbreviation) throw new Error(`Time sem sigla (ID ${id}).`);
  return abbreviation;
}

export function competitionAbbreviations(competition: string, provider: 'fd' | 'af', values: unknown[]) {
  const teams = new Map<number, { id: number; name?: string; tla?: string }>();
  for (const value of values) {
    if (value && typeof value === 'object' && 'id' in value && Number.isSafeInteger(value.id)) {
      const team = value as { id: number; name?: string; tla?: string };
      teams.set(team.id, team);
    }
  }
  const used = new Set<string>();
  const codes = new Map<number, string>();
  const exceptions = competition === 'brasileirao' && provider === 'fd' ? abbreviations : undefined;
  for (const [id, code] of exceptions ?? []) {
    codes.set(id, code);
    used.add(code);
  }
  for (const [id, team] of [...teams].sort(([a], [b]) => a - b)) {
    if (codes.has(id)) continue;
    const letters = (typeof team.name === 'string' ? team.name : '').normalize('NFD').toUpperCase().replace(/[^A-Z]/g, '');
    const supplied = typeof team.tla === 'string' && /^[A-Z]{3}$/.test(team.tla) ? team.tla : undefined;
    const base = supplied ?? letters.slice(0, 3).padEnd(3, 'X');
    let code = base;
    for (let offset = 0; used.has(code); offset++) {
      const index = (id + offset) % (26 * 26);
      code = base[0] + String.fromCharCode(65 + Math.floor(index / 26), 65 + index % 26);
      if (offset >= 26 * 26) throw new Error('Não há sigla disponível.');
    }
    used.add(code);
    codes.set(id, code);
  }
  return (id: number) => {
    const code = codes.get(id);
    if (!code) throw new Error(`Time sem sigla (ID ${id}).`);
    return code;
  };
}
