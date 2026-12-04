import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { api, setApiAuth } from './api';
import { forgetSession, logoutErp } from './erp/client';
import type { Profile } from './erp/normalize';
import { ErpDataProvider, type DataMode } from './erp/store';
import type { Identity } from './types';

// What is remembered on the phone (OS keystore): the GEU Trace session token and which data mode.
// The ERP password is not kept here; if the student chooses, lib/saved-login.ts keeps it in the keystore.
const KEY = 'geu.auth.v2';
type Saved = { kind: 'student'; token: string; mode: DataMode } | { kind: 'demo'; userId: string };

interface Session {
  user: Identity | null;
  mode: DataMode | null;
  ready: boolean;
  /** After the ERP (or sample) profile is read: register the student with GEU Trace. */
  signInStudent: (profile: Profile, mode: DataMode) => Promise<Identity>;
  signInDemo: (userId: string) => Promise<Identity>;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Identity | null>(null);
  const [mode, setMode] = useState<DataMode | null>(null);
  const [ready, setReady] = useState(false);

  const save = (s: Saved | null) =>
    (s ? SecureStore.setItemAsync(KEY, JSON.stringify(s)) : SecureStore.deleteItemAsync(KEY)).catch(() => undefined);

  const signInStudent = useCallback(async (p: Profile, m: DataMode) => {
    const { token, user: me } = await api.studentSignIn({
      student_id: p.studentId, name: p.name, programme: p.programme, semester: p.semester, section: p.section,
    });
    setApiAuth({ token });
    setUser(me);
    setMode(m);
    await save({ kind: 'student', token, mode: m });
    return me;
  }, []);

  const signInDemo = useCallback(async (userId: string) => {
    setApiAuth({ demoUserId: userId });
    try {
      const me = await api.me();
      setUser(me);
      setMode(null);
      await save({ kind: 'demo', userId });
      return me;
    } catch (e) {
      setApiAuth(null);
      throw e;
    }
  }, []);

  const signOut = useCallback(async () => {
    await api.signOut().catch(() => undefined);
    setApiAuth(null);
    await logoutErp(); // also end the ERP session on this phone, like the ERP website's Log out
    forgetSession();
    setUser(null);
    setMode(null);
    await save(null);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const raw = await SecureStore.getItemAsync(KEY);
        const saved = raw ? (JSON.parse(raw) as Saved) : null;
        if (saved?.kind === 'student') {
          setApiAuth({ token: saved.token });
          setUser(await api.me());
          setMode(saved.mode);
        } else if (saved?.kind === 'demo') {
          await signInDemo(saved.userId);
        }
      } catch {
        setApiAuth(null); // expired or server unreachable: start from the sign-in screen
      }
      setReady(true);
    })();
  }, [signInDemo]);

  return (
    <SessionContext.Provider value={{ user, mode, ready, signInStudent, signInDemo, signOut }}>
      <ErpDataProvider key={`${user?.user_id ?? 'none'}:${mode ?? 'none'}`} mode={user?.role === 'student' ? mode : null}>
        {children}
      </ErpDataProvider>
    </SessionContext.Provider>
  );
}

export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) throw new Error('useSession must be used inside SessionProvider');
  return s;
}
