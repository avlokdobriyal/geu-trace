// Exact attendance maths with integers only (same rules as backend geu_rag/attendance.py).
// For the 75% rule:  needed = max(0, 3t - 4a)          smallest n with (a+n)/(t+n) >= 3/4
//                    canSkip = max(0, floor((4a - 3t)/3)) largest k with a/(t+k) >= 3/4

import type { Exam, Holiday, Timetable } from './erp/normalize';

export function percentText(attended: number, total: number): string {
  if (total <= 0) return '—';
  return `${(Math.floor((attended * 10000) / total) / 100).toFixed(2)}%`; // rounded down, never up
}

export function meetsRule(attended: number, total: number): boolean {
  return total === 0 || 4 * attended >= 3 * total;
}

export function classesNeeded(attended: number, total: number): number {
  return Math.max(0, 3 * total - 4 * attended);
}

export function classesCanSkip(attended: number, total: number): number {
  return Math.max(0, Math.floor((4 * attended - 3 * total) / 3));
}

const DAY = 24 * 3600_000;
const toDate = (iso: string) => new Date(`${iso}T00:00:00`);

/** Lectures of a subject from tomorrow until (excluding) `until`, from the timetable minus holidays. */
export function remainingLectures(code: string, name: string, until: string, timetable: Timetable | null,
  holidays: Holiday[], today = new Date()): number | null {
  if (!timetable?.days.length) return null;
  const perDay: Record<string, number> = {};
  for (const d of timetable.days) {
    perDay[d.day.toLowerCase()] = d.periods.filter(
      (p) => (code && p.code.toUpperCase() === code.toUpperCase()) || p.name.toLowerCase() === name.toLowerCase(),
    ).length;
  }
  const off = new Set<string>();
  for (const h of holidays) {
    for (let t = toDate(h.start).getTime(); t <= toDate(h.end).getTime(); t += DAY) {
      off.add(new Date(t).toDateString());
    }
  }
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const end = toDate(until);
  if (end <= start) return 0;
  let n = 0;
  for (let t = start.getTime(); t < end.getTime(); t += DAY) {
    const d = new Date(t);
    if (off.has(d.toDateString())) continue;
    n += perDay[d.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase()] ?? 0;
  }
  return n;
}

export function nextExamFor(code: string, exams: Exam[], today = new Date()): Exam | undefined {
  const t = today.toISOString().slice(0, 10);
  return exams
    .filter((e) => e.code.toUpperCase() === code.toUpperCase() && e.date > t)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
}
