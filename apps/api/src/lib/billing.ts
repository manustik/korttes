/** Adds one month to a date, clamping day overflow (e.g. Jan 31 → Feb 28). */
export function addMonth(from: Date): Date {
  const date = new Date(from);
  const day = date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth() + 1);
  if (date.getUTCDate() < day) date.setUTCDate(0);
  return date;
}
