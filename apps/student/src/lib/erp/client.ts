/**
 * Talks to the GEHU ERP directly from the phone, with the student's own login.
 *
 * - The student types their own User ID, password and CAPTCHA. We never solve the CAPTCHA and we
 *   never try to get around the portal's checks.
 * - The password is sent only to the ERP, only at login, and is never stored or sent to GEU Trace.
 * - The ERP's session cookies (HttpOnly jwt / refreshToken) live in Android's own cookie store and
 *   are attached by the OS networking layer; the app never reads them.
 */
import * as Device from 'expo-device';
import { Dimensions, PixelRatio } from 'react-native';

import type {
  AntiforgeryResponse,
  CaptchaResponse,
  ChallengeResponse,
  ErpFlag,
  LoginResponse,
  WhoAmIResponse,
} from './types';

export const ERP_HOST = 'student.gehu.ac.in';
const BASE = `https://${ERP_HOST}/api`;
const TIMEOUT_MS = 25_000;

export type ErpErrorKind = 'network' | 'session' | 'csrf' | 'rejected' | 'unexpected';

export class ErpError extends Error {
  constructor(public kind: ErpErrorKind, message: string) {
    super(message);
  }
}

let xsrf: string | null = null; // anti-forgery token, echoed in X-XSRF-TOKEN on every POST
// Set when the ERP says we are not logged in. Until the student logs in again we make no more data
// calls: the ERP is not asked the same thing over and over.
let sessionEnded = false;

// The ERP issues a new anti-forgery token on every request for one and the newest cancels the older
// ones, so requests sent in parallel would trip over each other. Send them one at a time.
let queue: Promise<unknown> = Promise.resolve();
function raw(method: 'GET' | 'POST', path: string, body?: unknown): Promise<unknown> {
  const next = queue.then(() => send(method, path, body));
  queue = next.catch(() => undefined);
  return next;
}

async function send(method: 'GET' | 'POST', path: string, body?: unknown): Promise<unknown> {
  const used = xsrf;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      credentials: 'include',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        // The ERP rejects logins (Flag -7, "Session expired") unless the request names the ERP's own site,
        // as every browser does. These are the ERP's real address, not an imitation of anything.
        Origin: `https://${ERP_HOST}`,
        Referer: `https://${ERP_HOST}/`,
        ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
        ...(used ? { 'X-XSRF-TOKEN': used } : {}),
      },
      body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
    });
  } catch {
    throw new ErpError('network', 'Could not reach the university ERP. Check your connection, or the ERP may be down.');
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401) {
    sessionEnded = true;
    console.warn(`[erp] 401 on ${method} ${path}`); // path and status only: never bodies or cookies
    throw new ErpError('session', 'Your ERP session has ended. Please log in again.');
  }
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new ErpError('unexpected', `The ERP returned something unexpected (HTTP ${res.status}).`);
  }
  if (res.status === 403 && /csrf/i.test(text)) {
    if (xsrf === used) xsrf = null; // token went stale; the caller gets a fresh one and retries
    throw new ErpError('csrf', 'Security token expired. Please try again.');
  }
  if (!res.ok) {
    const msg = (data as ErpFlag | null)?.Msg;
    throw new ErpError('rejected', msg || `The ERP refused the request (HTTP ${res.status}).`);
  }
  return data;
}

let pendingXsrf: Promise<void> | null = null;
/** Get a token if we have none. Concurrent callers share one request instead of each fetching (and cancelling) one. */
function ensureXsrf(): Promise<void> {
  if (xsrf) return Promise.resolve();
  pendingXsrf ??= (async () => {
    try {
      const r = (await raw('GET', '/Auth/GetAntiforgeryToken')) as AntiforgeryResponse;
      if (r?.Flag !== 1 || !r.Token) throw new ErpError('unexpected', 'Could not start a secure session with the ERP.');
      xsrf = r.Token;
    } finally {
      pendingXsrf = null;
    }
  })();
  return pendingXsrf;
}

export async function getCaptcha(): Promise<{ id: string; imageBase64: string }> {
  xsrf = null; // a fresh login page gets a fresh token
  await ensureXsrf();
  const r = (await raw('POST', '/Auth/GetCaptcha')) as CaptchaResponse;
  if (!r?.CaptchaID || !r.CaptchaImage) throw new ErpError('unexpected', 'Could not load the CAPTCHA.');
  return { id: r.CaptchaID, imageBase64: r.CaptchaImage.replace(/^data:image\/\w+;base64,/, '') };
}

/** Real details of this device. We do not imitate a browser or fake a fingerprint. */
function deviceInfo() {
  const { width, height } = Dimensions.get('screen');
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return {
    Platform: 'android-app',
    Model: Device.modelName ?? 'unknown',
    OsName: Device.osName ?? 'Android',
    OsVersion: Device.osVersion ?? '',
    ScreenWidth: Math.round(width * PixelRatio.get()),
    ScreenHeight: Math.round(height * PixelRatio.get()),
    Timezone: tz,
    TimezoneOffset: new Date().getTimezoneOffset(),
    DeviceMemory: Device.totalMemory ? Math.round(Device.totalMemory / 2 ** 30) : undefined,
    UserAgent: `GEU-Trace/1.0 (${Device.osName ?? 'Android'} ${Device.osVersion ?? ''}; ${Device.modelName ?? ''})`,
  };
}

/**
 * End the ERP session on this phone, as the ERP website's own Log out does (POST /Auth/Logout).
 * Used on sign-out and before a new login, so switching accounts never collides with an old session.
 */
export async function logoutErp(): Promise<void> {
  try {
    await ensureXsrf();
    await raw('POST', '/Auth/Logout');
  } catch {
    // Already logged out, or the ERP is unreachable: nothing to end.
  }
  xsrf = null;
  sessionEnded = true;
}

export async function login(userId: string, password: string, captchaId: string, captchaText: string): Promise<LoginResponse> {
  // A leftover session (another account, or an old one) makes the ERP refuse the new login.
  await logoutErp();
  await ensureXsrf();
  // The handshake token is valid for ~30 s, so fetch it right before logging in.
  const challenge = (await raw('POST', '/Auth/PreLoginChallenge')) as ChallengeResponse;
  if (challenge?.Flag !== 1 || !challenge.Token) {
    throw new ErpError('unexpected', 'The ERP did not accept the login request. Please try again.');
  }
  const r = (await raw('POST', '/Auth/Login', {
    UserID: userId.trim(),
    Password: password,
    CaptchaID: captchaId,
    CaptchaText: captchaText.trim(),
    DeviceInfo: deviceInfo(),
    HandshakeToken: challenge.Token,
    Host: ERP_HOST,
    website: '',
  })) as LoginResponse;
  if (r?.Flag !== 1) throw new ErpError('rejected', r?.Msg || 'Login failed. Check your ID, password and CAPTCHA.');
  // The anti-forgery token is tied to who is logged in: the pre-login one is refused afterwards.
  xsrf = null;
  sessionEnded = false;
  return r;
}

export async function whoAmI(): Promise<WhoAmIResponse | null> {
  try {
    const r = (await raw('GET', '/Auth/WhoAmI')) as WhoAmIResponse;
    return r?.Flag === 1 ? r : null;
  } catch (e) {
    if (e instanceof ErpError && e.kind === 'session') return null;
    throw e;
  }
}

/**
 * A data call. A stale anti-forgery token is replaced and the call retried once. When the ERP session
 * has ended, the student logs in again (we do not use the ERP's refresh endpoint: it accepts only the
 * ERP's own website and app, and we do not try to get around that).
 */
export async function call<T>(path: string, body: unknown = {}): Promise<T> {
  if (sessionEnded) throw new ErpError('session', 'Your ERP session has ended. Please log in again.');
  const attempt = async () => {
    await ensureXsrf();
    return (await raw('POST', path, body)) as T;
  };
  try {
    return await attempt();
  } catch (e) {
    if (e instanceof ErpError && e.kind === 'csrf') return attempt();
    throw e;
  }
}

/**
 * A document the ERP returns as a PDF (ID card, fee receipt, admit card, marksheet). Same session,
 * headers and one-at-a-time queue as every other call; returns the raw bytes.
 */
export async function callPdf(path: string, body: unknown = {}): Promise<ArrayBuffer> {
  if (sessionEnded) throw new ErpError('session', 'Your ERP session has ended. Please log in again.');
  const attempt = async () => {
    await ensureXsrf();
    const run = () => sendPdf(path, body);
    const next = queue.then(run);
    queue = next.catch(() => undefined);
    return next;
  };
  try {
    return await attempt();
  } catch (e) {
    if (e instanceof ErpError && e.kind === 'csrf') return attempt();
    throw e;
  }
}

async function sendPdf(path: string, body: unknown): Promise<ArrayBuffer> {
  const used = xsrf;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60_000);
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method: 'POST',
      credentials: 'include',
      signal: controller.signal,
      headers: {
        Accept: 'application/pdf, application/json',
        Origin: `https://${ERP_HOST}`,
        Referer: `https://${ERP_HOST}/`,
        'Content-Type': 'application/json',
        ...(used ? { 'X-XSRF-TOKEN': used } : {}),
      },
      body: JSON.stringify(body ?? {}),
    });
  } catch {
    throw new ErpError('network', 'Could not reach the university ERP. Check your connection, or the ERP may be down.');
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401) {
    sessionEnded = true;
    throw new ErpError('session', 'Your ERP session has ended. Please log in again.');
  }
  const type = res.headers.get('content-type') ?? '';
  if (!type.includes('pdf')) {
    // The ERP answers errors (not eligible, session, CSRF) as JSON with a message.
    const text = await res.text();
    if (res.status === 403 && /csrf/i.test(text)) {
      if (xsrf === used) xsrf = null;
      throw new ErpError('csrf', 'Security token expired. Please try again.');
    }
    let msg: string | undefined;
    try {
      msg = (JSON.parse(text) as ErpFlag)?.Msg;
    } catch {
      msg = undefined;
    }
    throw new ErpError('rejected', msg || `The ERP did not return the document (HTTP ${res.status}).`);
  }
  return res.arrayBuffer();
}

export function forgetSession() {
  xsrf = null;
}
