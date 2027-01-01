/** What a record's own query loads to name the exam it's for (`examName`) and link to it. */
export const NAMED_EXAM = {
  columns: { id: true, role: true },
  with: { exam: { columns: { name: true } } },
} as const;

/** What a job's row shows, in the exams' table and on its exam's page. */
export const EXAM_JOB_COLUMNS = {
  board: true,
  examDate: true,
  id: true,
  language: true,
  nextCheckAt: true,
  role: true,
} as const;
