// SAMPLE DATA, clearly fictional, in the ERP's raw response shapes. Used for the offline demo
// ("Try with sample data") and as a fallback when the ERP is down. Shown in the app with a
// "Sample data" banner; never presented as a real student's records.
import type {
  AttendanceResponse,
  MenuDataResponse,
  MidMarksResponse,
  ResultSummaryResponse,
  ScheduleResponse,
  TimetableResponse,
} from './types';

const pad = (n: number) => String(n).padStart(2, '0');
const dmy = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
const inDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d;
};

export const SAMPLE_STUDENT_ID = 'SAMPLE01';

export function sampleMenu(): MenuDataResponse {
  return {
    MStaffmenuinfo: [{
      StudentID: SAMPLE_STUDENT_ID,
      StudentName: 'Sample Student',
      Course: 'BACHELOR OF TECHNOLOGY',
      Branch: 'B.Tech (CSE)',
      Section: 'C1',
      YearSem: 7,
      EnrollmentNo: 'SAMPLE-0001',
      PRollNo: '0000001',
      Mentor: 'Sample Mentor',
    }],
    MDashboardCircular: [
      { CirID: 1, Subject: 'Sample notice: End-term examination schedule released', DateFrom: dmy(inDays(-2)), ImageExtension: '.pdf' },
      { CirID: 2, Subject: 'Sample notice: Library hours extended during exams', DateFrom: dmy(inDays(-6)), ImageExtension: '.pdf' },
    ],
    MHoliday: [{ HOLIDAYNAME: 'Sample holiday', DATEFROM: dmy(inDays(6)), DATETO: dmy(inDays(6)), TOTALDAYS: 1 }],
  };
}

export function sampleAttendance(): AttendanceResponse {
  const rows = [
    { SubjectCode: 'TCS726', Subject: 'Business Intelligence', TotalLecture: 40, TotalPresent: 30 },
    { SubjectCode: 'TCS704', Subject: 'Advanced Computer Architecture', TotalLecture: 32, TotalPresent: 20 },
    { SubjectCode: 'TCS756', Subject: 'Human Computer Interaction', TotalLecture: 34, TotalPresent: 28 },
    { SubjectCode: 'TOE701', Subject: 'Organizational Behavior', TotalLecture: 26, TotalPresent: 18 },
  ];
  const held = rows.reduce((s, r) => s + r.TotalLecture, 0);
  const present = rows.reduce((s, r) => s + r.TotalPresent, 0);
  return {
    IsEmpty: false,
    StudentInfo: { Branch: 'B.Tech (CSE)', Section: 'C1', YearSem: 7 },
    Totals: {
      DateFrom: dmy(inDays(-120)),
      DateTo: dmy(new Date()),
      TotalLecture: held,
      TotalPresent: present,
      TotalPercentage: ((present / held) * 100).toFixed(2),
    },
    Subjects: rows,
  };
}

export function sampleTimetable(): TimetableResponse {
  const day = (DayName: string, a: string, b: string) => ({ DayName, Cells: [{ Subject: a }, { Subject: b }] });
  return {
    IsEmpty: false,
    ClassName: 'B.Tech (CSE) · Semester 7 · Section C1 (sample)',
    PeriodHeaders: ['(P1) 16:00-16:55', '(P2) 16:55-17:50'],
    Days: [
      day('Monday', 'Business Intelligence(TCS726),', 'Organizational Behavior(TOE701),'),
      day('Tuesday', 'Business Intelligence(TCS726),', 'Human Computer Interaction(TCS756),'),
      day('Wednesday', 'Advanced Computer Architecture(TCS704),', ''),
      day('Thursday', 'Human Computer Interaction(TCS756),', 'Advanced Computer Architecture(TCS704),'),
      day('Friday', 'Organizational Behavior(TOE701),', ''),
    ],
  };
}

export function sampleResults(): ResultSummaryResponse {
  return {
    IsEmpty: false,
    Rows: [
      { YearSem: '1', Marks: '780/1100', SGPA: 7.6, TotalBack: '0', Result: 'Pass' },
      { YearSem: '2', Marks: '840/1200', SGPA: 7.4, TotalBack: '0', Result: 'Pass' },
      { YearSem: '3', Marks: '870/1200', SGPA: 7.9, TotalBack: '0', Result: 'Pass' },
      { YearSem: '4', Marks: '860/1200', SGPA: 7.7, TotalBack: '0', Result: 'Pass' },
      { YearSem: '5', Marks: '900/1200', SGPA: 8.2, TotalBack: '0', Result: 'Pass' },
      { YearSem: '6', Marks: '885/1200', SGPA: 8.0, TotalBack: '0', Result: 'Pass' },
    ],
  };
}

export function sampleMarks(semester: number): MidMarksResponse {
  if (semester !== 7) return { IsEmpty: true, Rows: [] };
  return {
    IsEmpty: false,
    Rows: [
      { Subject: 'TCS704/Advanced Computer Architecture', MaxMarks: '25', Marks: '19' },
      { Subject: 'TCS726/Business Intelligence', MaxMarks: '25', Marks: '17' },
      { Subject: 'TCS756/Human Computer Interaction', MaxMarks: '25', Marks: '14' },
      { Subject: 'TOE701/Organizational Behavior', MaxMarks: '25', Marks: '20' },
    ],
  };
}

export function sampleExams(): ScheduleResponse {
  const row = (SubjectCode: string, Subject: string, days: number) => ({
    SubjectCode, Subject, YearSem: '7', ExamDate: dmy(inDays(days)),
    ExamTiming: 'SHIFT 3 (01:30 PM - 03:00 PM)', ExamSchedule: 'END TERM (SAMPLE)', Room: 'Room 106 (LT)',
  });
  return {
    IsEmpty: false,
    Rows: [
      row('TCS726', 'Business Intelligence', 12),
      row('TCS704', 'Advanced Computer Architecture', 14),
      row('TCS756', 'Human Computer Interaction', 16),
      row('TOE701', 'Organizational Behavior', 18),
    ],
  };
}
