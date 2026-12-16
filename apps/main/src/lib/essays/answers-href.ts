import {
  type WrittenSubjectPage,
  findWrittenSubjectKey,
} from "@zoonk/core/view-models/syllabus/written-subject-page";

/** The plan's page that lists a written answer, or null when the plan on screen has none for it. */
export function getAnswersHref(
  pages: readonly WrittenSubjectPage[],
  writing: Parameters<typeof findWrittenSubjectKey>[1],
) {
  const key = findWrittenSubjectKey(pages, writing);
  return key ? (`/plan/${encodeURIComponent(key)}` as const) : null;
}
