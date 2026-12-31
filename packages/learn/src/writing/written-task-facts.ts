import { type WrittenSubject } from "../syllabus/subject-written-score";

/** A written test's questions as the exam words them, with how many there are of each. */
export function writtenTaskFacts(tasks: WrittenSubject["tasks"]): string[] {
  return (tasks ?? []).map(({ count, description }) =>
    count > 1 ? `${count} × ${description}` : description,
  );
}
