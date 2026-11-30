import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { readCache, writeCache } from './cache';
import { call, ErpError } from './client';
import {
  attendanceFrom,
  examsFrom,
  holidaysFrom,
  marksFrom,
  noticesFrom,
  profileFrom,
  resultsFrom,
  timetableFrom,
  type Attendance,
  type Exam,
  type Holiday,
  type Notice,
  type Profile,
  type SemesterResult,
  type SubjectMarks,
  type Timetable,
} from './normalize';
import { sampleAttendance, sampleExams, sampleMarks, sampleMenu, sampleResults, sampleTimetable } from './sample';
import type { MenuDataResponse, MidMarksResponse } from './types';

export type DataMode = 'erp' | 'sample';
export type Source = 'menu' | 'attendance' | 'timetable' | 'results' | 'marks' | 'exams';

const HOUR = 3600_000;
const TTL: Record<Source, number> = {
  menu: 24 * 7 * HOUR,
  attendance: 6 * HOUR,
  timetable: 24 * HOUR,
  results: 24 * HOUR,
  marks: 24 * HOUR,
  exams: 6 * HOUR,
};
export const SOURCE_LABEL: Record<Source, string> = {
  menu: 'Profile & notices',
  attendance: 'Attendance',
  timetable: 'Timetable',
  results: 'Results',
  marks: 'Sessional marks',
  exams: 'Exam schedule',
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
      case 'marks': return Object.fromEntries(Array.from({ length: semester }, (_, i) => [i + 1, sampleMarks(i + 1)]));
    }
  }
  switch (source) {
    case 'menu': {
      const r = await call<MenuDataResponse>('/studentlogin/Get_StudentMenu_Data');
      // Keep only what we use. In particular, never store the student's photo.
      return {
        MStaffmenuinfo: (r.MStaffmenuinfo ?? []).map(({ ...p }) => {
          delete (p as Record<string, unknown>).Photo;
          return p;
        }),
        MDashboardCircular: r.MDashboardCircular ?? [],
        MHoliday: r.MHoliday ?? [],
      };
    }
    case 'attendance': return call('/Student/StudentAttendanceAcademic_Fill', ATT_BODY);
    case 'timetable': return call('/Student/StudentTimeTable_Fill', { ...ATT_BODY, TTID: 0 });
    case 'results': return call('/Student/StudentExamResult_GetSummary');
    case 'exams': return call('/Student/ScheduleSubject_Show', { RegID: 0 });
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
  fetchedAt: Partial<Record<Source, string>>;
}

const EMPTY: ErpSnapshot = {
  profile: null, holidays: [], notices: [], attendance: null, timetable: null,
  results: [], marks: [], exams: [], fetchedAt: {},
};

async function loadSnapshot(mode: DataMode): Promise<ErpSnapshot> {
  const k = (s: Source) => `${mode}:${s}`;
  const [menu, att, tt, res, marks, exams] = await Promise.all([
    readCache<MenuDataResponse>(k('menu')),
    readCache<never>(k('attendance')),
    readCache<never>(k('timetable')),
    readCache<never>(k('results')),
    readCache<Record<string, MidMarksResponse>>(k('marks')),
    readCache<never>(k('exams')),
  ]);
  return {
    profile: menu ? profileFrom(menu.value) : null,
    holidays: menu ? holidaysFrom(menu.value) : [],
    notices: menu ? noticesFrom(menu.value) : [],
    attendance: att ? attendanceFrom(att.value) : null,
    timetable: tt ? timetableFrom(tt.value) : null,
    results: res ? resultsFrom(res.value) : [],
    marks: marks ? Object.entries(marks.value).flatMap(([s, r]) => marksFrom(Number(s), r)) : [],
    exams: exams ? examsFrom(exams.value) : [],
    fetchedAt: {
      menu: menu?.fetchedAt, attendance: att?.fetchedAt, timetable: tt?.fetchedAt,
      results: res?.fetchedAt, marks: marks?.fetchedAt, exams: exams?.fetchedAt,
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
