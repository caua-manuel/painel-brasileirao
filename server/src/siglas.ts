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
