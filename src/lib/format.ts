// Spanish (Spain) formatting for dates shown in the UI and in emails.

const cache = new Map<string, Intl.DateTimeFormat>();

function fmt(timeZone: string, options: Intl.DateTimeFormatOptions) {
  const key = `${timeZone}|${JSON.stringify(options)}`;
  let value = cache.get(key);
  if (!value) {
    value = new Intl.DateTimeFormat("es-ES", { timeZone, ...options });
    cache.set(key, value);
  }
  return value;
}

/** "lunes, 4 de enero de 2027" */
export const formatLongDate = (date: Date, timeZone: string) =>
  fmt(timeZone, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);

/** "lun, 4 ene" */
export const formatShortDay = (date: Date, timeZone: string) =>
  fmt(timeZone, { weekday: "short", day: "numeric", month: "short" }).format(
    date,
  );

/** "09:30" */
export const formatClock = (date: Date, timeZone: string) =>
  fmt(timeZone, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);

/** "4 ene 2027, 09:30" */
export const formatShortDateTime = (date: Date, timeZone: string) =>
  fmt(timeZone, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);

/** "enero de 2027" */
export const formatMonth = (date: Date, timeZone: string) =>
  fmt(timeZone, { month: "long", year: "numeric" }).format(date);

/** "lunes, 4 de enero de 2027, de 09:30 a 10:00" */
export function formatRange(start: Date, end: Date, timeZone: string): string {
  return `${formatLongDate(start, timeZone)}, de ${formatClock(start, timeZone)} a ${formatClock(end, timeZone)}`;
}

/** "Europe/Madrid" -> "Europe/Madrid (GMT+1)" */
export function timeZoneLabel(timeZone: string, at = new Date()): string {
  const part = fmt(timeZone, { timeZoneName: "shortOffset" })
    .formatToParts(at)
    .find((p) => p.type === "timeZoneName");
  return `${timeZone.replace(/_/g, " ")}${part ? ` (${part.value})` : ""}`;
}

export function durationLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}
