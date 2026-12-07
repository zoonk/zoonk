import { listSubjectGroups } from "@zoonk/utils/exam-groups";
import { type ExamStructure } from "./blueprint-contract";

type CoveredSubject = Pick<
  ExamStructure["subjects"][number],
  "group" | "name" | "otherGroups" | "partOf"
>;

export function coversPlace({
  part,
  parts,
  subject,
}: {
  part: string | null;
  parts: readonly string[];
  subject: CoveredSubject;
}): boolean {
  const home = listSubjectGroups(subject)[0] ?? null;

  return (
    (part !== null && parts.includes(part)) ||
    (part === home && (parts.includes(subject.name) || parts.includes(subject.partOf ?? "")))
  );
}
