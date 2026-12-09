/** Date and number formatting through Intl. Dates read "3 Nov 2026". */

const dateFmt = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const dateTimeFmt = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const monthFmt = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });
const relFmt = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

export function formatDate(ms: number): string {
  return dateFmt.format(ms);
}

export function formatDateTime(ms: number): string {
  return dateTimeFmt.format(ms);
}

export function formatMonth(ms: number): string {
  return monthFmt.format(ms);
}

/** ISO string for the datetime attribute of a time element. */
export function isoDate(ms: number): string {
  return new Date(ms).toISOString();
}

/** "today", "yesterday", "3 days ago", "2 months ago". Always pair it with the absolute date. */
export function formatRelative(ms: number, now: number): string {
  const startOf = (t: number) => {
    const d = new Date(t);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  };
  const days = Math.round((startOf(ms) - startOf(now)) / 86400000);
  if (Math.abs(days) < 30) return relFmt.format(days, 'day');
  const months = Math.round(days / 30.44);
  if (Math.abs(months) < 12) return relFmt.format(months, 'month');
  return relFmt.format(Math.round(days / 365.25), 'year');
}

/** "45 min", "1 hr 20 min". */
export function formatMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (h === 0) return `${m}\u00a0min`;
  if (m === 0) return `${h}\u00a0hr`;
  return `${h}\u00a0hr ${m}\u00a0min`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${new Intl.NumberFormat('en').format(n)} ${n === 1 ? one : many}`;
}

export function timesMade(n: number): string {
  if (n === 0) return 'Never made';
  if (n === 1) return 'Made once';
  if (n === 2) return 'Made twice';
  return `Made ${n} times`;
}

export function formatBytes(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB'];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  const n = new Intl.NumberFormat('en', { maximumFractionDigits: v < 10 && i > 0 ? 1 : 0 }).format(
    v,
  );
  return `${n}\u00a0${units[i]}`;
}
