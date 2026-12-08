# GEU Trace app (React Native + Expo)

One app for both sides: students (ERP records, attendance what-ifs, Ask, assignments) and teachers
(assignments, review queue, review page with answer boxes). Expo SDK 58, React Native 0.88,
file-based routing with expo-router. Android is built today; iOS uses the same code and the same app
ID (`com.geutrace.app`) but has not been tested on a device yet.

See the [project README](../../README.md) for what the app does and how it fits with the backend.

## Run it

```bash
npm install
npx expo start
```

On Fedora, firewalld blocks Metro's port 8081: use `npx expo start --tunnel`, or open the port for the
session with `sudo firewall-cmd --add-port=8081/tcp`. For a USB phone you need adb
(`sudo dnf install android-tools`).

Release APK, backend address and day-to-day development: [docs/ANDROID-BUILD.md](../../docs/ANDROID-BUILD.md).

Checks:

```bash
npx tsc --noEmit
npx expo lint
```

## Where things are

| Path | What it holds |
|---|---|
| `src/app/login.tsx` | ERP login: ID, password, CAPTCHA, optional saved login |
| `src/app/student/` | Student tabs (home, attendance, academics, assignments, fees) and screens (Ask, exams, results, timetable, notices, grades, profile) |
| `src/app/teacher/` | Teacher tabs (assignments, review, you), new assignment, assignment detail, review page |
| `src/components/` | UI kit (`ui.tsx`), page view with answer boxes, grade card, attendance meter, charts |
| `src/lib/erp/` | ERP client, normaliser, SQLite cache, store, sample data, Q&A context |
| `src/lib/api.ts` | Calls to the GEU Trace backend |
| `src/constants/theme.ts` | Colours, type and spacing (see [docs/DESIGN.md](../../docs/DESIGN.md)) |

## Rules this app keeps

- **ERP login runs on the phone.** The password goes only to the ERP. A saved login lives in the
  phone's keystore (`expo-secure-store`) behind the fingerprint or screen lock. The backend never
  receives the password or the ERP session, only normalised records.
- **Offline first.** Fetch, save to `expo-sqlite`, render from the saved copy. A failed refresh never
  clears cached data, and each section shows when it was last synced.
- **Every fact shows its source.** Numbers come with the record and sync time behind them.
- **Students see approved grades only.**
