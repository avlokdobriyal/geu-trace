/** Turning raw ERP strings into calm, consistent text. */

/** "(P1) 16:00-16:55" -> { start: "16:00", end: "16:55" } */
export function periodTime(label: string): { start: string; end: string } | null {
  const m = label.match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/);
  return m ? { start: m[1].padStart(5, '0'), end: m[2].padStart(5, '0') } : null;
}

/** "SHIFT 3 (01:30 PM - 03:00 PM)" -> "1:30–3:00 pm" */
export function examTime(timing: string): string {
  const m = timing.match(/(\d{1,2}):(\d{2})\s*([AP]M)?\s*[-–]\s*(\d{1,2}):(\d{2})\s*([AP]M)?/i);
  if (!m) return sentence(timing);
  const a = `${Number(m[1])}:${m[2]}`;
  const b = `${Number(m[4])}:${m[5]}`;
  const ap = (s?: string) => (s ? ` ${s.toLowerCase()}` : '');
  return m[3] && m[6] && m[3].toUpperCase() === m[6].toUpperCase() ? `${a}–${b}${ap(m[6])}` : `${a}${ap(m[3])}–${b}${ap(m[6])}`;
}

/** "END TERM (SAMPLE)" -> "End term (sample)". Leaves mixed-case text alone. */
export function sentence(s: string): string {
  const t = s.trim().replace(/\s+,/g, ',').replace(/,(?=\S)/g, ', ');
  if (!t || t !== t.toUpperCase()) return t;
  const lower = t.toLowerCase();
  const out = lower.charAt(0).toUpperCase() + lower.slice(1);
  // Semester numerals stay numerals: "VII sem", not "vii sem".
  return out.replace(/\b(i{1,3}|iv|vi{0,3}|ix|x)\b(?=\s*(sem|semester|\)|,|$))/g, (m) => m.toUpperCase());
}

/** "Building (GEHU-DDN Campus) - Room (106 (LT))" -> "Room 106 (LT), GEHU-DDN Campus" */
export function roomText(raw: string): string {
  const m = raw.match(/^\s*Building\s*\((.*?)\)\s*-\s*Room\s*\((.*)\)\s*$/i);
  if (!m) return raw.trim();
  return `Room ${m[2].trim()}, ${m[1].trim()}`;
}

export function capital(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

/** "2026-12-13" -> "Sun 13 Dec" */
export function shortDay(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** "2026-12-13" -> "Sunday, 13 December" */
export function longDay(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
}

export function daysUntil(iso: string, today = new Date()): number {
  const a = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  return Math.round((new Date(`${iso}T00:00:00`).getTime() - a) / 86400000);
}

export function inDays(n: number): string {
  if (n <= 0) return 'today';
  if (n === 1) return 'tomorrow';
  return `in ${n} days`;
}

export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
}

export function todayIso(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Is this exam still ahead? Today's exam counts as done once its end time ("… - 03:00 PM") has passed. */
export function examAhead(e: { date: string; timing: string }, now = new Date()): boolean {
  const today = todayIso(now);
  if (e.date !== today) return e.date > today;
  const m = e.timing.match(/[-–]\s*(\d{1,2}):(\d{2})\s*([AP]M)?/i);
  if (!m) return true;
  let h = Number(m[1]);
  const ap = m[3]?.toUpperCase();
  if (ap === 'PM' && h < 12) h += 12;
  if (ap === 'AM' && h === 12) h = 0;
  return now.getHours() * 60 + now.getMinutes() < h * 60 + Number(m[2]);
}
