# Faculty web app (Next.js) — owner: Yug

Generated with `create-next-app` (Next.js 16, React 19, TypeScript, App Router, Tailwind, ESLint,
`src/` dir, `@/*` alias). Still the starter page.

```bash
npm install
npm run dev      # http://localhost:3000
npm run build
```

The backbone API runs on http://localhost:8000. Until real auth exists, send header
`X-User-Id: fac-demo`. The API has no CORS set up yet; add it (or a Next.js rewrite/proxy to
:8000) when the first screen starts calling it.

## Screens (first pass)
1. Login (teacher's own ERP credentials; faculty endpoints still to be mapped)
2. Create assignment: questions (typed or PDF), target sections, deadline, **marking scheme per
   question** (max marks, key points, partial marks, what to ignore, strictness, topics,
   test cases for code)
3. **Review queue: the hard gate.** `GET /review/queue`, least confident first. For each
   question show the page image, the engine's mark, justification, **evidence quote highlighted**,
   confidence, and any maths/code verification. Teacher edits marks then approves
   (`POST /review/{submission_id}/approve`). Nothing reaches students before this.
4. Integrity flags (M3): flagged pairs with similarity scores
5. Analytics (M5): item difficulty / discrimination, class weak topics — lowest priority
