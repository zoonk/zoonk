/** What a record's own query loads to name the exam it's for (`examName`) and link to it. */
export const NAMED_EXAM = {
  columns: { id: true, role: true },
  with: { exam: { columns: { name: true } } },
} as const;
