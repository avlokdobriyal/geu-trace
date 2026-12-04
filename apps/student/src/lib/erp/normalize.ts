// Raw ERP responses -> the app's own models. Defensive by design: a missing or renamed field gives
// an empty value, never a crash.
import type {
  AttendanceResponse,
  MenuDataResponse,
  MidMarksResponse,
  ResultSummaryResponse,
  ScheduleResponse,
  TimetableResponse, FeeDueDateResponse, FeeHeadResponse, ReceiptListResponse, TransactionListResponse,
  InstallmentResponse, TodayAttendanceResponse, DashboardDataResponse } from './types';

export interface Profile {
  studentId: string;
  name: string;
  programme: string; // branch, e.g. "B.Tech (CSE)"
  course: string; // e.g. "Bachelor of Technology"
  semester: number;
  section: string;
  enrollmentNo: string;
  rollNo: string; // university roll no, else class roll no
  universityRollNo: string;
  classRollNo: string;
  mentor: string;
  mentorEmail: string;
  mentorContact: string;
  email: string;
  officialEmail: string;
  mobile: string;
  dob: string | null; // ISO
  bloodGroup: string;
  status: string;
  college: string;
  university: string;
  photo: string | null; // base64 JPEG/PNG, stays on the phone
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
export interface Period { label: string; name: string; code: string; teacher: string }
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
/** "Name (CODE)", "Name (CODE),Teacher" or "CODE/Name" -> parts. Timetable cells carry the teacher. */
export function splitSubject(s: string): { name: string; code: string; teacher: string } {
  const clean = s.replace(/,\s*$/, '').trim();
  const paren = clean.match(/^(.*?)\s*\(([A-Z]{2,5}\s?-?\d{3}[A-Z]?)\)\s*(?:,\s*(.*))?$/);
  if (paren) {
    return { name: paren[1].trim(), code: paren[2].replace(/\s|-/g, ''), teacher: (paren[3] ?? '').replace(/\s+/g, ' ').trim() };
  }
  const slash = clean.match(/^([A-Z]{2,5}\s?-?\d{3}[A-Z]?)\s*\/\s*(.+)$/);
  if (slash) return { name: slash[2].trim(), code: slash[1].replace(/\s|-/g, ''), teacher: '' };
  return { name: clean, code: '', teacher: '' };
}

/** "BACHELOR OF BUSINESS ADMINISTRATION" -> "Bachelor of Business Administration". Mixed case is kept. */
export function titleCase(s: string): string {
  if (!s || s !== s.toUpperCase()) return s;
  return s.toLowerCase().split(' ').map((w, i) =>
    i > 0 && /^(of|and|in|the|for|to)$/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

/** The ERP fills unknown fields with "N/A", "NA" or "-": treat those as empty. */
const known = (v: unknown) => (/^(n\/?a|-+|null|none)$/i.test(str(v)) ? '' : str(v));

export function profileFrom(r: MenuDataResponse): Profile | null {
  const p = r?.MStaffmenuinfo?.[0];
  if (!p?.StudentID) return null;
  return {
    studentId: str(p.StudentID),
    name: str(p.StudentName).replace(/\s+/g, ' '),
    programme: known(p.Branch) || titleCase(known(p.Course)),
    semester: num(p.YearSem) ?? 0,
    section: str(p.Section).toUpperCase(),
    course: titleCase(known(p.Course)),
    enrollmentNo: str(p.EnrollmentNo),
    rollNo: str(p.PRollNo) || str(p.ClassRollNo),
    universityRollNo: str(p.PRollNo),
    classRollNo: str(p.ClassRollNo),
    mentor: known(p.Mentor),
    mentorEmail: known(p.MentorEmail),
    mentorContact: known(p.MentorContact),
    email: known(p.Email),
    officialEmail: known(p.OfficialMailID),
    mobile: known(p.MobileNO),
    dob: isoDate(p.DOB),
    bloodGroup: known(p.BloodGroup),
    status: known(p.StudentStatus),
    college: known(p.College),
    university: known(p.Univesity),
    photo: str(p.Photo).replace(/^data:image\/\w+;base64,/, '') || null,
  };
}

export interface FeeHead { label: string; semester: number | null; head: string; due: number; received: number; balance: number;
  scholarship: number }
export interface Fees {
  totalDue: number;
  totalReceived: number;
  balance: number;
  fine: number;
  excess: number;
  scholarship: number; // what scholarships and concessions covered
  dueDate: string | null; // ISO
  period: string;
  heads: FeeHead[];
}

export function feesFrom(r: { heads?: FeeHeadResponse; due?: FeeDueDateResponse } | null): Fees | null {
  const h = r?.heads;
  if (!h) return null;
  const heads = (h.HeadData ?? []).map((x) => ({
    label: str(x.YS) || (x.YearSem ? `Semester ${x.YearSem}` : ''),
    semester: num(x.YearSem),
    head: str(x.FeeHead),
    due: num(x.DueAmount) ?? 0,
    received: num(x.ReceivedAmount) ?? 0,
    balance: num(x.BalanceAmount) ?? 0,
    // The ERP's own concession figure, else whatever was neither paid nor still owed.
    scholarship: num(x.ConsessionAmount) || Math.max(0, (num(x.DueAmount) ?? 0) - (num(x.ReceivedAmount) ?? 0) - (num(x.BalanceAmount) ?? 0)),
  }));
  const totalDue = num(h.TotalDue) ?? heads.reduce((s, x) => s + x.due, 0);
  const totalReceived = num(h.TotalReceive) ?? heads.reduce((s, x) => s + x.received, 0);
  const balance = num(h.TotalBalance) ?? heads.reduce((s, x) => s + x.balance, 0);
  return {
    totalDue,
    totalReceived,
    balance,
    scholarship: Math.max(0, totalDue - totalReceived - balance),
    fine: num(h.FineAmount) ?? 0,
    excess: num(h.ExcessFee) ?? 0,
    dueDate: isoDate(r?.due?.DueDate),
    period: str(r?.due?.PeriodType),
    heads,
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

const firstToken = (v: unknown) => str(v).split(/\s+/)[0];

export interface FeeReceipt { bookId: number; receiptModeId: number; number: string; date: string | null; amount: number; remarks: string }
export function receiptsFrom(r: ReceiptListResponse | null): FeeReceipt[] {
  return (r?.Rows ?? [])
    .filter((x) => x.ReceiptModeID != null && x.BookID != null)
    .map((x) => ({ bookId: x.BookID as number, receiptModeId: x.ReceiptModeID as number, number: str(x.CombineReceiptNo),
      date: isoDate(x.ReceiptDate), amount: num(x.TotalAmount) ?? 0, remarks: str(x.Remarks) }))
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
}

export interface Payment { id: string; date: string | null; time: string; amount: number; status: string; ok: boolean;
  feeType: string; reference: string; session: string; reason: string }
export function paymentsFrom(r: TransactionListResponse | null): Payment[] {
  return (r?.Rows ?? []).map((x, i) => ({
    id: String(x.ID ?? i),
    date: isoDate(firstToken(x.TransactionDate)),
    time: (str(x.TransactionDate).split(/\s+/)[1] ?? '').slice(0, 5),
    amount: num(x.Amount) ?? 0,
    status: str(x.Status),
    ok: /success/i.test(str(x.Status)),
    feeType: str(x.FeeType),
    reference: str(x.TransactionID) || str(x.TransReferenceNo),
    session: str(x.Session),
    reason: str(x.CancelReason),
  })).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
}

export interface Installment { n: number; date: string | null; amount: number; scholarship: number; received: number; balance: number }
export interface InstallmentPlan { plan: string; semester: string; parts: Installment[] }
export function installmentsFrom(r: InstallmentResponse | null): InstallmentPlan[] {
  return (r?.Rows ?? []).map((x) => ({
    plan: str(x.PlanType),
    semester: str(x.YearSem),
    parts: [1, 2, 3, 4].map((n) => ({
      n, date: isoDate(x[`Date${n}`]), amount: num(x[`Installment${n}`]) ?? 0, scholarship: num(x[`Scholarship${n}`]) ?? 0,
      received: num(x[`Receiving${n}`]) ?? 0, balance: num(x[`Balance${n}`]) ?? 0,
    })).filter((p) => p.amount > 0 || p.date),
  }));
}

export type Mark = 'present' | 'absent' | 'not-marked';
export interface TodayPeriod { period: string; start: string; end: string; subject: string; code: string; teacher: string; mark: Mark }
export function todayFrom(r: TodayAttendanceResponse | null): TodayPeriod[] {
  return (Array.isArray(r) ? r : []).map((x) => {
    const [start = '', end = ''] = str(x.Duration).split(/\s*-\s*/);
    const a = str(x.Attendance).toUpperCase();
    return { period: str(x.Period), start, end, subject: str(x.Subject), code: str(x.SubjectCode),
      teacher: str(x.EmployeeName), mark: a.startsWith('P') ? 'present' : a.startsWith('A') ? 'absent' : 'not-marked' };
  });
}

export interface ProfileExtras { classCoordinator: string; abcId: string }
export function extrasFrom(r: DashboardDataResponse | null): ProfileExtras | null {
  const x = Array.isArray(r) ? r[0] : null;
  return x ? { classCoordinator: str(x.ClassCoordinater), abcId: str(x.ABCAccountNo) } : null;
}
