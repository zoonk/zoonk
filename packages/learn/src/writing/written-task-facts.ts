import { type WrittenSubject } from "../syllabus/subject-written-score";

export function writtenTaskFacts(tasks: WrittenSubject["tasks"]): string[] {
  return (tasks ?? []).map(({ count, description }) =>
    count > 1 ? `${count} × ${description}` : description,
  );
}
