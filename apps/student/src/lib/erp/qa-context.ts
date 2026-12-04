// Packs the records already on the phone into the Q&A request. Only academic records and their
// sync times leave the phone; never ERP credentials or session cookies.
import type { QAContext } from '../types';
import type { ErpSnapshot } from './store';

export function toQAContext(s: ErpSnapshot): QAContext {
  const fetched: Record<string, string> = {};
  const map: Record<string, string | undefined> = {
    attendance: s.fetchedAt.attendance,
    timetable: s.fetchedAt.timetable,
    holidays: s.fetchedAt.menu,
    results: s.fetchedAt.results,
    marks: s.fetchedAt.marks,
    exams: s.fetchedAt.exams,
    fees: s.fetchedAt.fees,
  };
  for (const [k, v] of Object.entries(map)) if (v) fetched[k] = v;
  return {
    today: new Date().toISOString().slice(0, 10),
    attendance: s.attendance?.subjects ?? [],
    timetable: (s.timetable?.days ?? []).map((d) => ({
      day: d.day,
      subjects: d.periods.map((p) => (p.code ? `${p.name}(${p.code})` : p.name)),
    })),
    holidays: s.holidays,
    results: s.results.map((r) => ({ semester: r.semester, sgpa: r.sgpa, marks: r.marks || null, result: r.result || null })),
    marks: s.marks.map((m) => ({
      semester: m.semester, code: m.code, subject: m.subject, marks: m.marks, max_marks: m.maxMarks,
    })),
    exams: s.exams.map((e) => ({ code: e.code, name: e.name, exam_date: e.date, timing: e.timing, room: e.room })),
    fees: s.fees ? { balance: s.fees.balance, total_due: s.fees.totalDue, received: s.fees.totalReceived,
      fine: s.fees.fine, scholarship: s.fees.scholarship, due_date: s.fees.dueDate } : null,
    fetched_at: fetched,
  };
}
