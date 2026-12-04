import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { readCache, writeCache } from './cache';
import { call, ErpError } from './client';
import {
  attendanceFrom,
  examsFrom,
  feesFrom,
  extrasFrom,
  installmentsFrom,
  paymentsFrom,
  receiptsFrom,
  todayFrom,
  holidaysFrom,
  marksFrom,
  noticesFrom,
  profileFrom,
  resultsFrom,
  timetableFrom,
  type Attendance,
  type Exam,
  type FeeReceipt,
  type Fees,
  type InstallmentPlan,
  type Payment,
  type ProfileExtras,
  type TodayPeriod,
  type Holiday,
  type Notice,
  type Profile,
  type SemesterResult,
  type SubjectMarks,
  type Timetable,
} from './normalize';
import {
  sampleAttendance, sampleExams, sampleExtras, sampleFees, sampleInstallments, sampleMarks, sampleMenu, samplePayments,
  sampleReceipts, sampleResults, sampleTimetable, sampleToday,
} from './sample';
import type {
  DashboardDataResponse, FeeDueDateResponse, FeeHeadResponse, InstallmentResponse, MenuDataResponse, MidMarksResponse,
  ReceiptListResponse, TodayAttendanceResponse, TransactionListResponse,
} from './types';

export type DataMode = 'erp' | 'sample';
export type Source = 'menu' | 'attendance' | 'timetable' | 'results' | 'marks' | 'exams' | 'fees' | 'receipts'
  | 'payments' | 'installments' | 'today' | 'extras';

const HOUR = 3600_000;
const TTL: Record<Source, number> = {
  menu: 24 * 7 * HOUR,
  attendance: 6 * HOUR,
  timetable: 24 * HOUR,
  results: 24 * HOUR,
  marks: 24 * HOUR,
  exams: 6 * HOUR,
  fees: 6 * HOUR,
  receipts: 24 * HOUR,
  payments: 24 * HOUR,
  installments: 24 * HOUR,
  today: HOUR / 4,
  extras: 24 * 7 * HOUR,
};
export const SOURCE_LABEL: Record<Source, string> = {
  menu: 'Profile & notices',
  attendance: 'Attendance',
  timetable: 'Timetable',
  results: 'Results',
  marks: 'Sessional marks',
  exams: 'Exam schedule',
  fees: 'Fee balance',
  receipts: 'Fee receipts',
  payments: 'Payment history',
  installments: 'Instalment plan',
  today: "Today's attendance",
  extras: 'Profile details',
};
const ATT_BODY = { uid: 0, UserLoginID: 0, BookID: 0, FSYID: 0, RegID: 0, SYID: 0 };

async function fetchSource(source: Source, mode: DataMode, semester: number): Promise<unknown> {
  if (mode === 'sample') {
    switch (source) {
      case 'menu': return sampleMenu();
      case 'attendance': return sampleAttendance();
      case 'timetable': return sampleTimetable();
      case 'results': return sampleResults();
      case 'exams': return sampleExams();
      case 'fees': return sampleFees();
      case 'receipts': return sampleReceipts();
      case 'payments': return samplePayments();
      case 'installments': return sampleInstallments();
      case 'today': return sampleToday();
      case 'extras': return sampleExtras();
      case 'marks': return Object.fromEntries(Array.from({ length: semester }, (_, i) => [i + 1, sampleMarks(i + 1)]));
    }
  }
  switch (source) {
    case 'menu': {
      const r = await call<MenuDataResponse>('/studentlogin/Get_StudentMenu_Data');
      // Kept in this phone's cache only (the photo too, for the profile card). Never sent to GEU Trace.
      return {
        MStaffmenuinfo: r.MStaffmenuinfo ?? [],
        MDashboardCircular: r.MDashboardCircular ?? [],
        MHoliday: r.MHoliday ?? [],
      };
    }
    case 'attendance': return call('/Student/StudentAttendanceAcademic_Fill', ATT_BODY);
    case 'timetable': return call('/Student/StudentTimeTable_Fill', { ...ATT_BODY, TTID: 0 });
    case 'results': return call('/Student/StudentExamResult_GetSummary');
    case 'exams': return call('/Student/ScheduleSubject_Show', { RegID: 0 });
    case 'fees': {
      // The same reads the ERP's fee page makes to show the balance. We never start a payment.
      const heads = await call<FeeHeadResponse>('/Student/OnlineFee_FillHead', { FeeType: 1, Duration: 1, HalfFullFee: 0 });
      const due = await call<FeeDueDateResponse>('/Student/OnlineFee_GetDueDate').catch(() => ({}));
      return { heads, due };
    }
    case 'receipts': return call('/Student/Receipt_GetList');
    case 'payments': return call('/Student/TransactionHistory_GetList');
    case 'installments': return call('/Student/FeeInstallment_GetData', { RegID: 0 });
    case 'today': return call('/Student/Dashboard_GetTodayAttendance');
    case 'extras': return call('/studentlogin/Get_StudentDashboardData');
    case 'marks': {
      const out: Record<number, MidMarksResponse> = {};
      for (let s = 1; s <= Math.max(1, semester); s++) {
        out[s] = await call<MidMarksResponse>('/Student/MidMarks_GetMarks', { RegID: 0, YearSem: s, CourseID: 0 });
      }
      return out;
    }
  }
}

export interface ErpSnapshot {
  profile: Profile | null;
  holidays: Holiday[];
  notices: Notice[];
  attendance: Attendance | null;
  timetable: Timetable | null;
  results: SemesterResult[];
  marks: SubjectMarks[];
  exams: Exam[];
  fees: Fees | null;
  receipts: FeeReceipt[];
  payments: Payment[];
  installments: InstallmentPlan[];
  today: TodayPeriod[] | null;
  extras: ProfileExtras | null;
  fetchedAt: Partial<Record<Source, string>>;
}

const EMPTY: ErpSnapshot = {
  profile: null, holidays: [], notices: [], attendance: null, timetable: null,
  results: [], marks: [], exams: [], fees: null, receipts: [], payments: [], installments: [], today: null, extras: null,
  fetchedAt: {},
};

async function loadSnapshot(mode: DataMode): Promise<ErpSnapshot> {
  const k = (s: Source) => `${mode}:${s}`;
  const [menu, att, tt, res, marks, exams, fees, rec, pay, inst, today, extras] = await Promise.all([
    readCache<MenuDataResponse>(k('menu')),
    readCache<never>(k('attendance')),
    readCache<never>(k('timetable')),
    readCache<never>(k('results')),
    readCache<Record<string, MidMarksResponse>>(k('marks')),
    readCache<never>(k('exams')),
    readCache<{ heads?: FeeHeadResponse; due?: FeeDueDateResponse }>(k('fees')),
    readCache<ReceiptListResponse>(k('receipts')),
    readCache<TransactionListResponse>(k('payments')),
    readCache<InstallmentResponse>(k('installments')),
    readCache<TodayAttendanceResponse>(k('today')),
    readCache<DashboardDataResponse>(k('extras')),
  ]);
  // "Today" is only today's: a cached copy from yesterday says nothing.
  const todayFresh = today && new Date(today.fetchedAt).toDateString() === new Date().toDateString();
  return {
    profile: menu ? profileFrom(menu.value) : null,
    holidays: menu ? holidaysFrom(menu.value) : [],
    notices: menu ? noticesFrom(menu.value) : [],
    attendance: att ? attendanceFrom(att.value) : null,
    timetable: tt ? timetableFrom(tt.value) : null,
    results: res ? resultsFrom(res.value) : [],
    marks: marks ? Object.entries(marks.value).flatMap(([s, r]) => marksFrom(Number(s), r)) : [],
    exams: exams ? examsFrom(exams.value) : [],
    fees: fees ? feesFrom(fees.value) : null,
    receipts: rec ? receiptsFrom(rec.value) : [],
    payments: pay ? paymentsFrom(pay.value) : [],
    installments: inst ? installmentsFrom(inst.value) : [],
    today: todayFresh && today ? todayFrom(today.value) : null,
    extras: extras ? extrasFrom(extras.value) : null,
    fetchedAt: {
      menu: menu?.fetchedAt, attendance: att?.fetchedAt, timetable: tt?.fetchedAt,
      results: res?.fetchedAt, marks: marks?.fetchedAt, exams: exams?.fetchedAt, fees: fees?.fetchedAt,
      receipts: rec?.fetchedAt, payments: pay?.fetchedAt, installments: inst?.fetchedAt, today: today?.fetchedAt,
      extras: extras?.fetchedAt,
    },
  };
}

interface ErpData {
  mode: DataMode | null;
  snapshot: ErpSnapshot;
  syncing: boolean;
  errors: Partial<Record<Source, string>>;
  needsLogin: boolean;
  /** Refresh stale sources (or all when `force`). Never clears data that is already cached. */
  refresh: (force?: boolean) => Promise<void>;
}

const Ctx = createContext<ErpData | null>(null);

export function ErpDataProvider({ mode, children }: { mode: DataMode | null; children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<ErpSnapshot>(EMPTY);
  const [syncing, setSyncing] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<Source, string>>>({});
  const [needsLogin, setNeedsLogin] = useState(false);

  const refresh = useCallback(async (force = false) => {
    if (!mode) return;
    setSyncing(true);
    const current = await loadSnapshot(mode);
    const now = Date.now();
    const stale = (Object.keys(TTL) as Source[]).filter((s) => {
      const at = current.fetchedAt[s];
      return force || !at || now - Date.parse(at) > TTL[s];
    });
    // Profile first: the semester decides which sessional marks to fetch.
    const order: Source[] = stale.includes('menu') ? ['menu', ...stale.filter((s) => s !== 'menu')] : stale;
    const newErrors: Partial<Record<Source, string>> = {};
    let sessionEnded = false;
    let semester = current.profile?.semester ?? 0;
    const run = async (s: Source) => {
      try {
        const value = await fetchSource(s, mode, semester);
        await writeCache(`${mode}:${s}`, value);
        if (s === 'menu') semester = profileFrom(value as MenuDataResponse)?.semester ?? semester;
      } catch (e) {
        newErrors[s] = e instanceof Error ? e.message : String(e);
        if (e instanceof ErpError && e.kind === 'session') sessionEnded = true;
      }
    };
    if (order[0] === 'menu') await run('menu');
    await Promise.all(order.filter((s) => s !== 'menu').map(run));
    setErrors(newErrors);
    setNeedsLogin(sessionEnded); // only the latest sync decides; a successful one clears the banner
    setSnapshot(await loadSnapshot(mode));
    setSyncing(false);
  }, [mode]);

  // The provider is remounted (keyed by mode) when the mode changes, so state starts fresh here.
  useEffect(() => {
    if (!mode) return;
    let alive = true;
    loadSnapshot(mode).then(async (s) => {
      if (!alive) return;
      setSnapshot(s); // show cached data immediately
      await refresh(false); // then refresh whatever is stale, in the background
    });
    return () => {
      alive = false;
    };
  }, [mode, refresh]);

  const value = useMemo(
    () => ({ mode, snapshot, syncing, errors, needsLogin, refresh }),
    [mode, snapshot, syncing, errors, needsLogin, refresh],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useErpData(): ErpData {
  const v = useContext(Ctx);
  if (!v) throw new Error('useErpData must be used inside ErpDataProvider');
  return v;
}

/** Fetch the profile right after login (needed to register the student with GEU Trace). */
export async function fetchProfileNow(mode: DataMode): Promise<Profile> {
  const value = await fetchSource('menu', mode, 0);
  await writeCache(`${mode}:menu`, value);
  const p = profileFrom(value as MenuDataResponse);
  if (!p) throw new Error('Logged in, but could not read your student profile from the ERP.');
  return p;
}
