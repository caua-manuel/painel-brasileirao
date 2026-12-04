const formatters = new Map<string, Intl.DateTimeFormat>();

export function brasiliaDateTime(instant: Date): string {
  return localDateTime(instant, 'America/Sao_Paulo');
}

export function localDateTime(instant: Date, timeZone: string): string {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZoneName: 'longOffset',
    });
    formatters.set(timeZone, formatter);
  }
  const date = Object.fromEntries(formatter.formatToParts(instant).map(part => [part.type, part.value]));
  return `${date.year}-${date.month}-${date.day}T${date.hour}:${date.minute}:${date.second}${date.timeZoneName.slice(3) || '+00:00'}`;
}

export function shiftDate(date: string, days: number): string {
  const instant = new Date(`${date}T00:00:00Z`);
  instant.setUTCDate(instant.getUTCDate() + days);
  return instant.toISOString().slice(0, 10);
}
