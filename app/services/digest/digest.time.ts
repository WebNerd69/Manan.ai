export type DateWindow = { start: Date; end: Date };

export function isValidTimeZone(value: string | undefined): value is string {
  if (!value) return false;
  try { new Intl.DateTimeFormat("en-US", { timeZone: value }).format(); return true; } catch { return false; }
}

function localDateParts(date: Date, timeZone: string) {
  const values = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  return Object.fromEntries(values.map((part) => [part.type, part.value]));
}

/** Convert a wall-clock date/time into an instant without assuming a fixed UTC offset. */
export function zonedDateTimeToUtc(year: number, month: number, day: number, timeZone: string): Date {
  const target = Date.UTC(year, month - 1, day);
  let candidate = target;
  const formatter = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  for (let iteration = 0; iteration < 4; iteration += 1) {
    const parts = Object.fromEntries(formatter.formatToParts(new Date(candidate)).map((part) => [part.type, Number(part.value)]));
    const represented = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
    const delta = target - represented;
    candidate += delta;
    if (delta === 0) break;
  }
  return new Date(candidate);
}

export function getDigestWindow(range: "today" | "week", timezone: string, now = new Date()): DateWindow {
  if (range === "week") return { start: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000), end: now };
  const parts = localDateParts(now, timezone);
  const year = Number(parts.year), month = Number(parts.month), day = Number(parts.day);
  return { start: zonedDateTimeToUtc(year, month, day, timezone), end: zonedDateTimeToUtc(year, month, day + 1, timezone) };
}
