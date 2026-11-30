# ERP integration: what we know

**Verified end to end on 2026-11-30** with a real student login from the Expo app on an Android
phone. The portal (Cyborg ERP, rebuilt Nov 2026) is an Angular app over a JSON API at
`https://student.gehu.ac.in/api`. The old `/Account/*` and `/Web_StudentAcademic/*` paths return 405.
The deemed campus (`student.geu.ac.in`) runs the same build.

## Design
- **Our own native login screen.** The student types their ERP ID, password and the CAPTCHA shown
  in the image. The app calls the ERP **directly from the phone**. The password goes only to the
  ERP, is never stored, and never reaches the GEU Trace server.
- **We never get around the ERP's checks.** No CAPTCHA solving, no imitating the ERP's own website
  or app, no fake device fingerprint. Where an endpoint accepts only the ERP's own clients (see
  RefreshToken below), we do without it.
- **Read-only.** Only the student's own data, only reads.
- **Offline-first.** Every reply is saved in SQLite on the phone with its fetch time; screens render
  from the saved copy. A failed refresh never deletes saved data. The student's photo is dropped
  before saving.
- The server receives only the normalised profile needed to register the student (ID, name,
  programme, semester, section) and, for Ask, the records relevant to the question.

## Login flow
1. `GET  /Auth/GetAntiforgeryToken` → `{Flag:1, Token}` and an `XSRF-TOKEN` cookie.
2. `POST /Auth/GetCaptcha {}` → `{CaptchaID, CaptchaImage}` (base64 220×55 PNG).
3. `POST /Auth/PreLoginChallenge {}` → `{Flag:1, Token, ExpiresInSec:30}`: the handshake token,
   fetched right before logging in.
4. `POST /Auth/Login {UserID, Password, CaptchaID, CaptchaText, DeviceInfo, HandshakeToken,
   Host:"student.gehu.ac.in", website:""}` → `{Flag:1, Msg:"Login successful.", …}`.
   `website` is a honeypot field and stays empty. `DeviceInfo` carries the phone's real details.
   Turnstile loads on the website but no Turnstile token is needed for login.
5. Session cookies (set by the ERP, kept by Android's cookie store, never read by the app):
   `jwt` (HttpOnly, 15 min), `refreshToken` (HttpOnly, 7 days), `.AspNetCore.Session`
   (HttpOnly, session-only).

## Rules the ERP enforces (all learned the hard way)
- **`Origin` / `Referer` must be `https://student.gehu.ac.in`.** Without them, Login answers
  `Flag:-7 "Session expired. Please refresh and try again."` even with correct credentials.
  Every browser sends these; the app sends the ERP's real address.
- **Every POST needs `X-XSRF-TOKEN`** matching the `XSRF-TOKEN` cookie.
- **Each `GetAntiforgeryToken` call issues a new token and cancels the old ones.** Requests sent
  in parallel with their own token fetches fail with `403 "CSRF validation failed"`. The app
  sends ERP requests one at a time and shares a single in-flight token fetch.
- **The token is tied to who is logged in:** the pre-login token is rejected after login, so the
  app fetches a fresh one right after `Login`. On a CSRF 403 it fetches a new token and retries once.
- **`POST /Auth/RefreshToken` returns `403 "Direct browser access not allowed."`** for us. It is
  meant for the ERP's own website/app only, so we do not use it.
- **Android drops session-only cookies when the app process restarts**, so after the app is
  closed (or the 15-min session ends) data calls return 401.

**Result:** after a 401 the app stops calling the ERP, keeps showing saved data, and shows
"Your ERP session has ended" with a "Log in again" button. After logging in again it refreshes
everything at once.

## Data endpoints (all `POST`, placeholder bodies; the server identifies the student by cookie)
| What | Path | Body |
|---|---|---|
| Profile, notices, holidays | `/studentlogin/Get_StudentMenu_Data` | `{}` |
| Attendance (totals + subjects) | `/Student/StudentAttendanceAcademic_Fill` | `{uid:0,UserLoginID:0,BookID:0,FSYID:0,RegID:0,SYID:0}` |
| Attendance dates | `/Student/StudentAttendanceAcademic_FillDates` | same |
| Timetable | `/Student/StudentTimeTable_Fill` | same + `TTID:0` |
| Result summary (SGPA per sem) | `/Student/StudentExamResult_GetSummary` | `{}` |
| Marksheet PDF (base64) | `/Student/StudentExamResult_Marksheet` | `{YearSem}` |
| Sessional marks | `/Student/MidMarks_GetMarks` | `{RegID:0, YearSem:n, CourseID:0}` |
| Exam schedule | `/Student/ScheduleSubject_Show` | `{RegID:0}` |
| Notice PDF (base64) | `/studentlogin/Get_CircularFile` | `{CirID}` |

Refresh TTLs in the app: profile 7 days; attendance and exams 6 h; timetable, results and marks
1 day. Pull-to-refresh fetches everything.

## Still to verify
- [ ] Per-subject attendance row shape: 7th-semester attendance is not recorded, so we need a
      capture from a junior's account (with their permission).
- [ ] Faculty side: which ERP endpoint lists the sections a teacher teaches (demo teacher for now).

## Residual risks
- The vendor can change the API again; endpoint paths should move to remote config.
- The university may object to a third-party client; raise it with the department before a pilot.
- If the ERP blocks the app, sample mode still demonstrates every feature, and the assessment side
  only needs the ERP for identity (fallback: our own accounts with sections from a class list).
