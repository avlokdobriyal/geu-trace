# App design system

Decided 2026-12-01 (direction approved by Avlok). Goal: an app students *want* to open, nothing like a
government ERP. Built with our own components (no shadcn / NativeWind), Android + iOS.
Process followed: [unslop](https://github.com/heydamir/unslop) (CC BY 4.0, by Damir Sokolovsky) and the
frontend-design skill; skills installed in `.claude/skills/`.

## Direction (revised 2026-12-01: palette "Minimal yet warm", chosen by Avlok)
- **Product:** a GEHU student's daily companion (classes, attendance, marks, exams, assignments) that
  always shows its source, plus the teacher's grading desk.
- **Character:** unhurried, warm, exact. Paper, not screen.
- **World:** the college day on paper: an eggshell page, charcoal ink, a vanilla highlighter.
- **Moment:** the attendance meter on Today (big %, bar, plain sentence, attend/miss what-if, haptic
  tick when the projection crosses 75%).
- **Signature:** the 75% tick on every attendance bar (`<Bar>`), and the same bar-and-tick is the app
  icon and splash mark.

## Tokens (`apps/student/src/constants/theme.ts`)
- Light (default feel): eggshell ground `#F3EEE4`, card paper `#FBF8F2` (never pure white), ink
  `#2A2522`, taupe `#6E6660`, dark vanilla `#E5D3A6` for highlights/selection. Dark: warm charcoal
  `#1B1816` with off-white "paper" buttons. Follows the phone setting.
- **Colour roles:** actions, links and the active tab are **ink** (buttons are charcoal with paper
  text). **Jelly bean red `#C8423D` only means "needs your attention"** (below 75%, needs review, due
  soon). Sage = safe, ochre = warning/sample. Never use red as a normal action colour.
- Type: **Bricolage Grotesque** (500/600) for titles, headings and big numbers; **Figtree**
  (400/500/600) for reading. Sentence case, tabular figures, no uppercase labels, no italics, no
  serif display (beige + serif is the stock AI look), no emoji (lucide icons, one stroke).
- 4px grid; radii 12 controls, 18 cards. Motion is unhurried: one soft ease-out
  (`bezier(0.22,1,0.36,1)`), 140/240/420 ms, bars settle over 700 ms, each screen's content rises 10px
  in a short stagger on open, presses dim and scale to 0.98. Reduce-motion respected everywhere.
- Ink-coloured links use `TextLink` (label + arrow) so they still read as tappable.

## Components (`components/ui.tsx`)
`Screen` (large title for tab screens), `Section`, `Card`, `List` + `Row`, `Button`, `Field`,
`Stepper`, `Bar`, `AnimatedNumber`, `Pill`/`StatusPill`, `Skeleton`, `Empty`, `ErrorText`, `Press`,
`haptic`. Plus `attendance-meter`, `sgpa-chart`, `step-track`, `grade-card` (`Evidence`), `page-view`.

## Navigation
Students: tabs Today, Attendance, Ask, Assignments, You (records, refresh, sign out).
Teachers: tabs Assignments, Review (least confident first), You. Pushed screens use native headers.

## Rules for new screens
Rows, not boxes-in-boxes. One primary action. Raw ERP strings go through `lib/format.ts`. Every ERP
number keeps its receipt (`Receipt`). Sample mode is a small tag, not a banner.
