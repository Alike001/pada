export type Day = string; // "2026-12-28", in the bank's own time zone

function parse(day: Day): Date {
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || format(date) !== day) throw new Error(`${day} is not a real date`);
  return date;
}

const format = (date: Date): Day => date.toISOString().slice(0, 10);

export function addDays(day: Day, n: number): Day {
  const date = parse(day);
  date.setUTCDate(date.getUTCDate() + n);
  return format(date);
}

export function daysBetween(from: Day, to: Day): number {
  return (parse(to).getTime() - parse(from).getTime()) / 86_400_000;
}

/** Same date next month, or that month's last day when the date does not exist. */
export function addMonth(day: Day): Day {
  const date = parse(day);
  const lastOfNext = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 2, 0));
  if (date.getUTCDate() < lastOfNext.getUTCDate()) lastOfNext.setUTCDate(date.getUTCDate());
  return format(lastOfNext);
}

export function isWorkingDay(day: Day, holidays: ReadonlySet<Day>): boolean {
  const weekday = parse(day).getUTCDay();
  return weekday !== 0 && weekday !== 6 && !holidays.has(day);
}

/** The nth working day after `day`. The day itself is never counted. */
export function addWorkingDays(day: Day, n: number, holidays: ReadonlySet<Day>): Day {
  let result = day;
  for (let left = n; left > 0; ) {
    result = addDays(result, 1);
    if (isWorkingDay(result, holidays)) left--;
  }
  return result;
}
