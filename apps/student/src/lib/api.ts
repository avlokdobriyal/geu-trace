import type {
  AgentAnswer,
  Assignment,
  QAContext,
  GradeRecord,
  Identity,
  QuestionScheme,
  Section,
  SimilarityPair,
  Submission,
  SubmissionSummary,
} from './types';

/**
 * Backend address. Phone over USB: run `adb reverse tcp:8000 tcp:8000` and keep the default.
 * Android emulator: http://10.0.2.2:8000. Same Wi-Fi: http://<laptop-ip>:8000.
 */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export type ApiAuth = { token: string } | { demoUserId: string } | null;
let auth: ApiAuth = null;
export function setApiAuth(a: ApiAuth) {
  auth = a;
}
export function authHeaders(): Record<string, string> {
  if (!auth) return {};
  return 'token' in auth ? { Authorization: `Bearer ${auth.token}` } : { 'X-User-Id': auth.demoUserId };
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { Accept: 'application/json', ...authHeaders(), ...(init.headers ?? {}) },
    });
  } catch (e) {
    console.warn(`[api] ${init.method ?? 'GET'} ${path} failed before reaching the server:`, e);
    throw new ApiError(0, `Cannot reach the GEU Trace server at ${API_URL}`);
  }
  const text = await res.text();
  const body = text ? safeJson(text) : null;
  if (!res.ok) {
    throw new ApiError(res.status, describeError(body) ?? `Request failed (${res.status})`);
  }
  return body as T;
}

/**
 * File upload via React Native's XMLHttpRequest, which streams a { uri, name, type } part natively.
 * Expo's global fetch (SDK 54+) rejects that form, and in Expo Go its File API may not read the
 * picked file, so uploads use XHR.
 */
function uploadFile<T>(path: string, file: { uri: string; name: string; mimeType?: string }): Promise<T> {
  const form = new FormData();
  form.append('file', { uri: file.uri, name: file.name, type: file.mimeType ?? 'application/pdf' } as never);
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_URL}${path}`);
    xhr.setRequestHeader('Accept', 'application/json');
    for (const [k, v] of Object.entries(authHeaders())) xhr.setRequestHeader(k, v);
    xhr.timeout = 120_000;
    xhr.onload = () => {
      const body = xhr.responseText ? safeJson(xhr.responseText) : null;
      if (xhr.status >= 200 && xhr.status < 300) resolve(body as T);
      else reject(new ApiError(xhr.status, describeError(body) ?? `Upload failed (${xhr.status})`));
    };
    const fail = (why: string) => () => {
      console.warn(`[api] upload ${path} failed: ${why}`);
      reject(new ApiError(0, `Upload failed (${why}). Is the GEU Trace server at ${API_URL} running?`));
    };
    xhr.onerror = fail('network error');
    xhr.ontimeout = fail('timed out');
    xhr.send(form);
  });
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function describeError(body: unknown): string | null {
  if (!body || typeof body !== 'object' || !('detail' in body)) return null;
  const detail = (body as { detail: unknown }).detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((d) => (d && typeof d === 'object' && 'msg' in d ? String((d as { msg: unknown }).msg) : ''))
      .filter(Boolean)
      .join('; ');
  }
  return null;
}

const json = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export const api = {
  me: () => request<Identity>('/me'),
  /** Register the identity read from the student's own ERP profile. No ERP credentials are sent. */
  studentSignIn: (p: { student_id: string; name: string; programme: string; semester: number; section: string }) =>
    request<{ token: string; user: Identity }>('/auth/student', json(p)),
  signOut: () => request<null>('/auth/sign-out', { method: 'POST' }),
  ask: (question: string, context: QAContext) => request<AgentAnswer>('/qa', json({ question, context })),

  assignments: () => request<Assignment[]>('/assignments'),
  assignment: (id: string) => request<Assignment>(`/assignments/${id}`),
  createAssignment: (body: {
    title: string;
    course_code: string;
    targets: Section[];
    deadline: string;
    scheme: Partial<QuestionScheme>[];
  }) => request<Assignment>('/assignments', json(body)),
  similarity: (assignmentId: string) => request<SimilarityPair[]>(`/assignments/${assignmentId}/similarity`),
  setKeyPoints: (assignmentId: string, questionId: string, keyPoints: string[]) =>
    request<Assignment>(`/assignments/${assignmentId}/questions/${questionId}/key-points`, {
      ...json({ key_points: keyPoints }),
      method: 'PUT',
    }),

  submissions: (assignmentId: string) =>
    request<SubmissionSummary[]>(`/assignments/${assignmentId}/submissions`),
  submission: (sid: string) => request<Submission>(`/submissions/${sid}`),
  grades: (sid: string) => request<GradeRecord[]>(`/submissions/${sid}/grades`),
  pageUrl: (sid: string, page: number) => `${API_URL}/submissions/${sid}/pages/${page}.png`,

  upload: (assignmentId: string, file: { uri: string; name: string; mimeType?: string }) =>
    uploadFile<Submission>(`/assignments/${assignmentId}/submissions`, file),

  reviewQueue: () => request<GradeRecord[]>('/review/queue'),
  approve: (sid: string, edits: { question_id: string; marks: number; reason?: string }[]) =>
    request<GradeRecord[]>(`/review/${sid}/approve`, json({ edits })),
  regrade: (sid: string) => request<Submission>(`/submissions/${sid}/regrade`, { method: 'POST' }),

  myGrades: () => request<GradeRecord[]>('/students/me/grades'),
};
