// Raw ERP responses -> the app's own models. Defensive by design: a missing or renamed field gives
// an empty value, never a crash.
import type {
  AttendanceResponse,
  MenuDataResponse,
  MidMarksResponse,
  ResultSummaryResponse,
  ScheduleResponse,
  TimetableResponse,
} from './types';

export interface Profile {
  studentId: string;
  name: string;
  programme: string;
  semester: number;
  section: string;
  enrollmentNo: string;
  rollNo: string;
  mentor: string;
}
export interface Holiday { name: string; start: string; end: string } // ISO dates
export interface Notice { id: number; subject: string; date: string | null; hasFile: boolean }
export interface SubjectAttendance { code: string; name: string; attended: number; total: number }
export interface Attendance {
  from: string | null;
  to: string | null;
  totalLectures: number;
  present: number;
  percentage: string | null;
  subjects: SubjectAttendance[];
}
export interface Period { label: string; name: string; code: string }
export interface TimetableDay { day: string; periods: Period[] }
export interface Timetable { className: string; days: TimetableDay[] }
export interface SemesterResult { semester: number; marks: string; sgpa: number | null; backs: string; result: string }
export interface SubjectMarks { semester: number; code: string; subject: string; marks: number | null; maxMarks: number | null }
export interface Exam { code: string; name: string; date: string; timing: string; room: string; schedule: string }

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim());
const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : parseFloat(str(v));
  return Number.isFinite(n) ? n : null;
};

/** dd/MM/yyyy, dd-MM-yyyy, dd-Mon-yyyy, yyyy-MM-dd or ISO -> yyyy-MM-dd (or null). */
export function isoDate(v: unknown): string | null {
  const s = str(v);
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})[ -]([A-Za-z]{3})[a-z]*[ -](\d{4})/);
  if (m) {
    const i = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(m[2].toLowerCase());
    if (i >= 0) return `${m[3]}-${String(i + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  return null;
}

/** "Business Intelligence(TCS726)," -> { name, code }. */
export function splitSubject(s: string): { name: string; code: string } {
  const clean = s.replace(/,\s*$/, '').trim();
  const paren = clean.match(/^(.*?)\s*\(([A-Z]{2,5}\s?-?\d{3}[A-Z]?)\)\s*$/);
  if (paren) return { name: paren[1].trim(), code: paren[2].replace(/\s|-/g, '') };
  const slash = clean.match(/^([A-Z]{2,5}\s?-?\d{3}[A-Z]?)\s*\/\s*(.+)$/);
  if (slash) return { name: slash[2].trim(), code: slash[1].replace(/\s|-/g, '') };
  return { name: clean, code: '' };
}

export function profileFrom(r: MenuDataResponse): Profile | null {
  const p = r?.MStaffmenuinfo?.[0];
  if (!p?.StudentID) return null;
  return {
    studentId: str(p.StudentID),
    name: str(p.StudentName).replace(/\s+/g, ' '),
    programme: str(p.Branch) || str(p.Course),
    semester: num(p.YearSem) ?? 0,
    section: str(p.Section).toUpperCase(),
    enrollmentNo: str(p.EnrollmentNo),
    rollNo: str(p.PRollNo) || str(p.ClassRollNo),
    mentor: str(p.Mentor),
  };
}

export function holidaysFrom(r: MenuDataResponse): Holiday[] {
  return (r?.MHoliday ?? []).flatMap((h) => {
    const start = isoDate(h.DATEFROM);
    const end = isoDate(h.DATETO) ?? start;
    return start && end ? [{ name: str(h.HOLIDAYNAME), start, end }] : [];
  });
}

export function noticesFrom(r: MenuDataResponse): Notice[] {
  return (r?.MDashboardCircular ?? []).flatMap((c) =>
    c.CirID ? [{ id: c.CirID, subject: str(c.Subject), date: isoDate(c.DateFrom), hasFile: !!c.ImageExtension }] : [],
  );
}

function pick(row: Record<string, unknown>, ...patterns: RegExp[]): unknown {
  for (const p of patterns) {
    const k = Object.keys(row).find((key) => p.test(key));
    if (k !== undefined && row[k] !== null && row[k] !== '') return row[k];
  }
  return undefined;
}

export function attendanceFrom(r: AttendanceResponse): Attendance {
  const subjects = (r?.Subjects ?? []).flatMap((row) => {
    const rawName = str(pick(row, /^subject(name)?$/i, /subject/i, /name/i));
    const split = splitSubject(rawName);
    const code = str(pick(row, /code/i)) || split.code;
    const attended = num(pick(row, /^(total)?present(only)?$/i, /present/i, /attend/i));
    const total = num(pick(row, /^total(lecture|class)/i, /lecture/i, /held/i, /total/i));
    if (attended == null || total == null || total < attended) return [];
    return [{ code: code.toUpperCase(), name: split.name || code, attended, total }];
  });
  const t = r?.Totals ?? {};
  return {
    from: isoDate(t.DateFrom),
    to: isoDate(t.DateTo),
    totalLectures: num(t.TotalLecture) ?? 0,
    present: num(t.TotalPresent) ?? 0,
    percentage: t.TotalPercentage ?? null,
    subjects,
  };
}

export function timetableFrom(r: TimetableResponse): Timetable {
  const headers = r?.PeriodHeaders ?? [];
  return {
    className: str(r?.ClassName),
    days: (r?.Days ?? []).map((d) => ({
      day: str(d.DayName),
      periods: (d.Cells ?? []).flatMap((c, i) => {
        const s = str(c.Subject);
        if (!s) return [];
        return [{ label: headers[i] ?? `P${i + 1}`, ...splitSubject(s) }];
      }),
    })),
  };
}

export function resultsFrom(r: ResultSummaryResponse): SemesterResult[] {
  return (r?.Rows ?? []).flatMap((row) => {
    const semester = num(row.YearSem);
    return semester == null
      ? []
      : [{ semester, marks: str(row.Marks), sgpa: num(row.SGPA), backs: str(row.TotalBack), result: str(row.Result) }];
  });
}

export function marksFrom(semester: number, r: MidMarksResponse): SubjectMarks[] {
  return (r?.Rows ?? []).flatMap((row) => {
    const s = str(row.Subject);
    if (!s) return [];
    const { name, code } = splitSubject(s);
    return [{ semester, code, subject: name, marks: num(row.Marks), maxMarks: num(row.MaxMarks) }];
  });
}

export function examsFrom(r: ScheduleResponse): Exam[] {
  return (r?.Rows ?? []).flatMap((row) => {
    const date = isoDate(row.ExamDate);
    if (!date) return [];
    return [{
      code: str(row.SubjectCode).toUpperCase(),
      name: str(row.Subject),
      date,
      timing: str(row.ExamTiming),
      room: str(row.Room),
      schedule: str(row.ExamSchedule),
    }];
  });
}
