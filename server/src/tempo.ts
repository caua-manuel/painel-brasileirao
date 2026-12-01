const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZoneName: 'longOffset',
});

export function brasiliaDateTime(instant: Date): string {
  const date = Object.fromEntries(formatter.formatToParts(instant).map(part => [part.type, part.value]));
  return `${date.year}-${date.month}-${date.day}T${date.hour}:${date.minute}:${date.second}${date.timeZoneName.slice(3) || '+00:00'}`;
}

export function shiftDate(date: string, days: number): string {
  const instant = new Date(`${date}T00:00:00Z`);
  instant.setUTCDate(instant.getUTCDate() + days);
  return instant.toISOString().slice(0, 10);
}
