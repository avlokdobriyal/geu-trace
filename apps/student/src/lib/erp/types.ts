// Raw response shapes of the GEHU ERP (Cyborg ERP) JSON API, from a capture of the student portal
// (Nov 2026). Fields we don't use are left out. Every field is optional: the vendor changes things.

export interface ErpFlag {
  Flag?: number;
  Msg?: string;
}

export interface AntiforgeryResponse extends ErpFlag {
  Token?: string;
}

export interface CaptchaResponse {
  CaptchaID?: string;
  CaptchaImage?: string; // base64 PNG
}

export interface ChallengeResponse extends ErpFlag {
  Token?: string;
  ExpiresInSec?: number;
}

export interface LoginResponse extends ErpFlag {
  UserID?: string;
  UserType?: number;
  MustChangePassword?: boolean;
  MustChangeCredentials?: boolean;
}

export interface WhoAmIResponse extends ErpFlag {
  UserId?: string;
  Role?: string;
}

export interface RawProfile {
  RegID?: number;
  StudentID?: string;
  EnrollmentNo?: string;
  StudentName?: string;
  Course?: string;
  Branch?: string;
  Section?: string;
  YearSem?: number | string;
  ClassRollNo?: string;
  PRollNo?: string;
  Mentor?: string;
  MentorEmail?: string;
  MentorContact?: string;
  OfficialMailID?: string;
  Email?: string;
  MobileNO?: string;
  DOB?: string;
  BloodGroup?: string;
  StudentStatus?: string;
  College?: string;
  Univesity?: string; // sic, as the ERP spells it
  Photo?: string; // base64; kept on the phone only
}

export interface RawCircular {
  CirID?: number;
  Subject?: string;
  DateFrom?: string; // dd/MM/yyyy
  DateTo?: string;
  ImageExtension?: string;
  ByDepartment?: string;
}

export interface RawHoliday {
  DATEFROM?: string;
  DATETO?: string;
  HOLIDAYNAME?: string;
  HOLIDAYTYPE?: string;
  TOTALDAYS?: number;
}

export interface MenuDataResponse {
  MStaffmenuinfo?: RawProfile[];
  MDashboardCircular?: RawCircular[];
  MHoliday?: RawHoliday[];
}

export interface AttendanceResponse {
  IsEmpty?: boolean;
  StudentInfo?: { Course?: string; Branch?: string; Section?: string; YearSem?: number };
  Totals?: {
    DateFrom?: string;
    DateTo?: string;
    TotalLecture?: number;
    TotalPresent?: number;
    TotalLeave?: number;
    TotalAbsent?: number;
    TotalPercentage?: string;
  };
  // Per-subject rows: shape not yet captured (7th-semester attendance is empty). Parsed defensively.
  Subjects?: Record<string, unknown>[];
}

export interface TimetableResponse {
  IsEmpty?: boolean;
  ClassName?: string;
  PeriodHeaders?: string[];
  Days?: { DayName?: string; Cells?: { Subject?: string; IsSubstituted?: boolean; SubstituteText?: string }[] }[];
}

export interface ResultSummaryResponse {
  IsEmpty?: boolean;
  Rows?: { YearSem?: string; Marks?: string; SGPA?: number; TotalBack?: string; Result?: string }[];
}

export interface MidMarksResponse {
  IsEmpty?: boolean;
  Rows?: { Subject?: string; MaxMarks?: string; Marks?: string }[];
}

export interface ScheduleResponse {
  IsEmpty?: boolean;
  Rows?: {
    Subject?: string;
    SubjectCode?: string;
    YearSem?: string;
    ExamDate?: string; // dd/MM/yyyy
    ExamTiming?: string;
    ExamSchedule?: string;
    Room?: string;
  }[];
}

export interface RawFeeHead {
  YS?: string;
  YearSem?: number;
  FeeHead?: string;
  DueAmount?: number;
  ReceivedAmount?: number;
  BalanceAmount?: number;
  ConsessionAmount?: number;
}

/** POST /Student/OnlineFee_FillHead {FeeType:1, Duration:1, HalfFullFee:0}: read only, we never pay. */
export interface FeeHeadResponse {
  IsEmpty?: boolean;
  HeadData?: RawFeeHead[];
  TotalDue?: number;
  TotalReceive?: number;
  TotalBalance?: number;
  FineAmount?: number;
  ExcessFee?: number;
}

export interface FeeDueDateResponse {
  PeriodType?: string;
  DueDate?: string;
}

/** POST /Student/Receipt_GetList {} */
export interface ReceiptListResponse {
  IsEmpty?: boolean;
  Rows?: { ReceiptModeID?: number; BookID?: number; CombineReceiptNo?: string; ReceiptDate?: string;
    TotalAmount?: number; Remarks?: string }[];
}

/** POST /Student/TransactionHistory_GetList {} (online payment attempts, incl. failed ones) */
export interface TransactionListResponse {
  IsEmpty?: boolean;
  Rows?: { ID?: number; YearSem?: string; Status?: string; CancelReason?: string; TransReferenceNo?: string;
    TransactionID?: string; TransactionDate?: string; Amount?: number; FeeType?: string; Session?: string }[];
}

/** POST /Student/FeeInstallment_GetData {RegID:0}: up to four instalments per row. */
export interface InstallmentResponse {
  IsEmpty?: boolean;
  Rows?: Record<string, string | undefined>[];
}

/** POST /Student/Dashboard_GetTodayAttendance {}: Attendance is "P", "A" or "N.M." (not marked). */
export type TodayAttendanceResponse = { Period?: string; Duration?: string; Subject?: string; SubjectCode?: string;
  EmployeeName?: string; Attendance?: string }[];

/** POST /studentlogin/Get_StudentDashboardData {}: the profile with a few extra fields. */
export type DashboardDataResponse = { ClassCoordinater?: string; ABCAccountNo?: string; CourseCode?: string }[];
