import { type SyllabusSubject, type SyllabusView } from "./syllabus-contract";

/**
 * A subject by its key, or by a task of its written test. A written answer keeps its task's key, so
 * its screen links to the page that lists it without reading the plan.
 */
export function findSubjectPage({
  name,
  subjects,
  writtenPractice,
}: {
  name: string;
  subjects: readonly SyllabusSubject[];
  writtenPractice: SyllabusView["writtenPractice"];
}): SyllabusSubject | undefined {
  const written = writtenPractice?.subjects?.find(({ points }) =>
    points.tasks.some(({ key }) => key === name),
  );

  return (
    subjects.find(({ key }) => key === name) ??
    (written && subjects.find(({ writtenPart }) => writtenPart === written.points.name))
  );
}
