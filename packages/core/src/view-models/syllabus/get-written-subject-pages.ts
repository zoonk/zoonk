import "server-only";
import { getPathSyllabusView } from "./get-syllabus-view";
import { type WrittenSubjectPage } from "./written-subject-page";

/** Empty unless the plan on screen is this goal's: the plan's pages show one goal at a time. */
export async function getWrittenSubjectPages(goalId: string | null): Promise<WrittenSubjectPage[]> {
  const result = goalId ? await getPathSyllabusView() : null;

  if (result?.status !== "ready" || result.syllabus.goal.id !== goalId) {
    return [];
  }

  const { subjects, writtenPractice } = result.syllabus;

  return subjects.flatMap(({ key, writtenPart }) => {
    const written = writtenPractice?.subjects?.find(({ points }) => points.name === writtenPart);

    return written
      ? [{ key, part: written.points.name, taskKeys: written.points.tasks.map((task) => task.key) }]
      : [];
  });
}
