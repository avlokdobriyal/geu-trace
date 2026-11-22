# ERP integration — what we know

Source: `~/major-project/ERP-feasibility-VERIFIED.md` (2026-09-07) plus later notes (2026-09-23).
Verdict at the time: **fully doable, not a project risk.**

## The ERP
- GEHU Hill (ours): `https://student.gehu.ac.in/` · Deemed campus: `https://student.geu.ac.in/`
- ASP.NET app. Auth = `ASP.NET_SessionId` + `__RequestVerificationToken` cookies.
- **Responses are JSON, not HTML.** No scraping. (Older drafts said "scraped HTML, no API" — wrong.)

## Reference clients (not our code — read for the flow only)
- **GEU One** — Play Store `com.binbard.geu.one`. Solves the login CAPTCHA on-device with Google
  ML-Kit OCR. Blog: binbard.org/blog/posts/building-up-geu-one-from-grounds-up/
- **abhijeetSinghRajput/geu-erp** on GitHub (Node backend + React). Login flow and endpoints were
  read from its `auth.controller.js`. Last endpoint-relevant commit 2025-12-03.

## Login flow
1. `GET` base URL → session cookie; scrape `__RequestVerificationToken` from hidden input.
2. `POST /Account/showcaptchaImage` → CAPTCHA PNG.
3. `POST` base URL, form-encoded: `UserName, Password, captcha, __RequestVerificationToken,
   hdnMsg=GEU, checkOnline=0` → **302 + new auth cookies** on success.
4. Every later call: send cookies + header `X-Requested-With: XMLHttpRequest`.
5. A redirect back to a page titled "Graphic Era" = session dead → silent re-login.

CAPTCHA is the only friction: password in OS keystore + on-device CAPTCHA OCR → silent re-login on
timeout, with a retry loop for failed solves. Fallback: show the CAPTCHA to the user to type.

## Endpoints (all JSON)
| Data | Endpoint |
|---|---|
| Attendance (per subject) | `/Web_StudentAcademic/GetSubjectDetailStudentAcademicFromLive`, `/Web_StudentAcademic/FillAttendanceDetail_ostulgn` |
| Marks / marksheet | `/Web_StudentAcademic/FillMarksheet` |
| Exam summary | `/Web_StudentAcademic/GetStudentExamSummary` |
| Back papers | `/Web_StudentAcademic/GetStudentBackPapers` |
| Admit card | `/Web_Exam/GetAdmitCardSlctStudentRecord` (found 2026-09-23 in geu-erp) |
| Profile | `/Account/GetStudentDetail` |
| ID card | `/Account/StudentIDCardPrint` |
| Notices / circulars | `/Account/GetCircularIntention`, `/Web_Teaching/GetCircularDetails` |
| Fees | `/Web_StudentFinance/FillHead`, receipt: `/Web_StudentFinance/GetStudentFeeReceipt_ostulgn` |
| Recovery | `/Account/ResetPassword`, `/Account/ForgotPassword`, `/Account/ForgotID` |

## Faculty side
Teachers log in with **their own ERP credentials**. Faculty endpoints exist but differ from student
ones and have **not been mapped yet** — must be confirmed by hand (DevTools on a faculty login).

## Still to close by hand (logged into a real account, DevTools → Network)
- [ ] 2026-09-23: student.gehu.ac.in got an update — confirm endpoints above still work (likely UI-only).
- [ ] Record the real JSON shapes for attendance and marks → model the local SQLite + server schema.
- [ ] Measure session timeout → sets how often silent re-login fires.
- [ ] Map faculty endpoints (identity, which sections a teacher teaches).
- [ ] How programme / semester / section is exposed in the profile JSON (needed for targeting).

## Client design (decided)
- Offline-first: fetch on login → local SQLite → every screen renders from cache.
- Auto-refresh TTL per type: attendance ~daily, notices often, marks rarely, ID card ~never.
- Manual global refresh: parallel fan-out, per-section status, partial failure is normal,
  **never clear cache before new data lands**, cooldown against spam, "last synced" per section.
- Be polite to the college server: backoff on failure. Endpoint paths in remote config.
- Admit card + ID card cached offline is the install driver (exam-hall gate, no signal).

## Risks
- Endpoints change → remote config.
- CAPTCHA gets harder → user types it.
- Someone asks us to stop → raise the app in the same department conversation as the checker pilot.
