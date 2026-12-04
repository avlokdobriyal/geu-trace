# Demo data

The demo uses **real handwritten exam scripts from a public dataset**, not made-up pages.

## Source
Dinesh K P (Anna University, Chennai), *A Dataset of Digitized Student Examination Papers, Answer
Keys, and Manual Evaluations for Automated Grading Research*, Mendeley Data V1, 14 April 2026,
DOI [10.17632/sf3kvjwknt.1](https://doi.org/10.17632/sf3kvjwknt.1), licence **CC BY 4.0**.

- 50 students, a Data Science exam: Part I 20 MCQs (1 mark), **Part II 15 short answers (2 marks)**.
- Scanned handwritten answer sheets (PDF, 2–6 pages), the question paper, the answer key, and the
  teacher's mark for every question (`Teacher_manual_marks_Anonymized.csv`).
- Stored, git-ignored, in `backend/data/datasets/anna-ds-exam/` (171 MB). `SOURCE.md` there records
  the credit.
- **Not copied:** `file.txt` and `Student_MCQ.csv`. Despite the dataset's anonymisation they contain
  what look like real student roll numbers and names. Only `Student_N` files and the anonymised marks
  are used, anywhere.
- To get it again: open the DOI page in a browser and use *Download All* (the file service refuses
  scripted downloads, and we don't get around that), then unpack and copy as above.

## The demo assignment
`backend/scripts/seed_demo.py` (backend running on :8000):
- the demo teacher creates **"Data Science test, Part II"**: questions 21–35 and the dataset's own
  answer key as key points, 2 marks each, for B.Tech (CSE) semester 7 section C1;
- eight scripts are uploaded by demo students `sample-01` … `sample-08` ("Sample student 01" …):
  Student_11, 29, 1, 21, 7, 3, 15, 18 (teacher's Part II marks 28.5, 24, 21, 18, 15, 13, 8, 5);
- each is graded before the next is uploaded (free-tier rate limit); about 4 minutes per script;
- re-running skips scripts already graded; `demo_mapping.json` records who got which script.

- **Staged copy (clearly constructed, not real copying):** `sample-09` submits the same scanned file as
  `sample-05` (Student_7), to demonstrate the copy check's "identical file" case. The eight real
  scripts contain one genuine "worth a look" pair (Q22, a 14-word shared run).

## What it shows
- Answers written out of order, labelled "21.", "26." … are found on the page (15/15 on a 6-page script).
- The grader is stricter than this teacher on partly relevant answers: the teacher review gate is
  where those marks are raised, and every change is logged as ground truth.
- Copy check on real short answers: stock phrases ("supervised learning is a type of machine learning
  that", 8–9 words) were flagged at first; a question now needs an unbroken 12-word shared run, and
  "very similar" needs several questions or the identical file.
- Dataset quirk: the teacher's mark for Q34 can exceed its stated 2 marks (e.g. 4.0). The evaluation
  treats such cells explicitly rather than silently.
