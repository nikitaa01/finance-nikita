const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function toDateKey(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(date);
}

export function dateKeyToUtcNoon(dateKey: string): Date {
  if (!DATE_KEY_RE.test(dateKey)) {
    throw new Error(`Invalid date key: ${dateKey}`);
  }

  const [yearStr, monthStr, dayStr] = dateKey.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) {
    throw new Error(`Invalid date key: ${dateKey}`);
  }

  return new Date(Date.UTC(year, month - 1, day, 12, 0, 0, 0));
}

export function utcNoonToDateKey(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getCalendarParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);

  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
  };
}

export function getCurrentMonthBounds(timeZone: string) {
  const now = new Date();
  const { year, month, day } = getCalendarParts(now, timeZone);
  const firstDayKey = `${year}-${String(month).padStart(2, "0")}-01`;
  const todayKey = toDateKey(now, timeZone);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

  return { year, month, firstDayKey, todayKey, daysInMonth };
}

export function normalizeExpenseDate(date: Date, timeZone: string): Date {
  return dateKeyToUtcNoon(toDateKey(date, timeZone));
}

export function formatDateKeyLabel(dateKey: string, locale = "es-ES"): string {
  if (!DATE_KEY_RE.test(dateKey)) {
    return dateKey;
  }

  const date = dateKeyToUtcNoon(dateKey);
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  }).format(date);
}
