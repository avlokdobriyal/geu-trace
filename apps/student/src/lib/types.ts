// Mirrors backend/src/geu_contracts. Keep in sync when the contracts change.

export type Role = 'student' | 'faculty';

export interface Section {
  programme: string;
  semester: number;
  section: string;
}

export interface Identity {
  user_id: string;
  name: string;
  role: Role;
  sections: Section[];
}

export interface QuestionScheme {
  question_id: string;
  question_text: string;
  max_marks: number;
  key_points: string[];
  /** Drafted by AI when the teacher left them empty; false once the teacher edits or confirms them. */
  key_points_drafted?: boolean;
  partial_marks: boolean;
  ignore: string[];
  strictness: number;
  topics: string[];
}

export interface Assignment {
  assignment_id: string;
  created_by: string;
  title: string;
  course_code: string;
  targets: Section[];
  deadline: string;
  scheme: QuestionScheme[];
}

export type SubmissionStatus = 'received' | 'grading' | 'graded' | 'failed';

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Region {
  question_id: string;
  page_number: number;
  box: Box;
}

export interface Submission {
  submission_id: string;
  assignment_id: string;
  student_id: string;
  submitted_at: string;
  status: SubmissionStatus;
  error: string | null;
  page_count: number;
  engine: string | null;
  mode: string | null;
  regions?: Region[];
  /** [width, height] in pixels of each stored page; region boxes are in these pixels. */
  page_sizes?: [number, number][];
}

export interface SubmissionSummary extends Submission {
  student_name: string;
  approved: boolean;
  total_marks: number | null;
  max_marks: number | null;
}

export interface QuestionGrade {
  question_id: string;
  marks: number;
  max_marks: number;
  justification: string;
  evidence_quote: string;
  evidence_page: number | null;
  confidence: number;
  answer_found: boolean;
  transcription: string;
  flags: string[];
}

export interface GradeRecord {
  submission_id: string;
  student_id: string;
  assignment_id: string;
  status: 'pending_review' | 'approved';
  engine_marks: number;
  grade: QuestionGrade;
  topics: string[];
}

// ---- cited Q&A (mirrors geu_contracts.rag) ----

export interface Citation {
  source: string;
  record_id?: string | null;
  fetched_at: string;
  excerpt?: string | null;
}

export interface AgentAnswer {
  answer: string;
  intent: string;
  citations: Citation[];
}

export interface QAContext {
  today: string;
  attendance: { code: string; name: string; attended: number; total: number }[];
  timetable: { day: string; subjects: string[] }[];
  holidays: { name: string; start: string; end: string }[];
  results: { semester: number; sgpa: number | null; marks: string | null; result: string | null }[];
  marks: { semester: number; code: string; subject: string; marks: number | null; max_marks: number | null }[];
  exams: { code: string; name: string; exam_date: string; timing: string; room: string }[];
  fees?: { balance: number; total_due: number; received: number; fine: number; scholarship: number;
    due_date: string | null } | null;
  fetched_at: Record<string, string>;
}

export const FLAG_LABELS: Record<string, string> = {
  not_located: 'Answer not located on the page; graded from the whole page',
  marks_clamped: 'Model gave more than the maximum; capped',
  no_evidence: 'No evidence quote given',
  evidence_not_in_answer: 'Evidence quote does not match what was read',
  missing_from_model: 'Model returned no grade for this question',
};

export interface SimilarQuestion {
  question_id: string;
  score: number;
  passages: string[];
}

/** Two submissions with suspiciously similar answers: evidence for the teacher, not a verdict. */
export interface SimilarityPair {
  submission_a: string;
  student_a: string;
  submission_b: string;
  student_b: string;
  score: number;
  level: 'high' | 'medium';
  identical_file: boolean;
  questions: SimilarQuestion[];
}
