# Student app (React Native + Expo, Android first) — owner: Yug

Generated with `create-expo-app` (Expo SDK 58, React Native 0.88, file-based routing in
`src/app`). The starter screens are still the Expo template; replace them with ours below.
Already added: `expo-sqlite` (offline cache), `expo-secure-store` (Android Keystore for the ERP
password), `expo-document-picker` (pick the scanned PDF).

## Run it (Fedora 44)

```bash
npm install
npx expo start
```

Open in **Expo Go** on an Android phone on the same Wi-Fi. firewalld blocks Metro's port by default:
either `npx expo start --tunnel`, or `sudo firewall-cmd --add-port=8081/tcp` for this session.
USB debugging needs `sudo dnf install android-tools` (adb). An emulator needs Android Studio
(Flatpak or the JetBrains Toolbox), which isn't installed yet.

Known: `npx tsc --noEmit` reports one type error inside the template's web-only
`src/components/app-tabs.web.tsx`. It goes away when the starter tabs are replaced.

## Rules this app must keep
- **ERP login runs on the phone.** Password lives only in `expo-secure-store`. The backend never
  receives the ERP password or session cookie, only normalised records.
- **Offline-first.** Fetch → `expo-sqlite` → every screen renders from the local copy.
- **Refresh:** per-type TTLs (attendance ~daily, notices often, marks rarely, ID card ~never) +
  a manual global refresh that runs in parallel, shows status per section, and **never clears
  cached data before new data lands**. Show "last synced" per section.
- **Every fact shows its receipt:** source + sync time under each number.
- ERP endpoint paths come from remote config, not hard-coded. See `docs/ERP-INTEGRATION.md`.

## Screens (first pass)
1. Login (ERP username, password, CAPTCHA auto-read with manual fallback)
2. Home: attendance per subject with "attend N / can skip N" (from `POST /attendance/outlook`, port 8002)
3. Marks · Notices · Admit card + ID card (offline)
4. Ask (agent chat, cited answers)
5. Assignments: list for my section → upload one scanned PDF → status
6. My grades + weak topics (approved grades only, `GET /students/me/grades`)
7. Community (Mess/Canteen, PG/Housing, Lost & Found; report button) — lowest priority

Design reference: `~/major-project/trace-home-mockup.html`.
