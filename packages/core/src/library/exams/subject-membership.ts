import { listSubjectGroups } from "@zoonk/utils/exam-groups";
import { type ExamStructure, type PartNumbers } from "./blueprint-contract";

type Subject = ExamStructure["subjects"][number];

export function listSubjectParts(
  subject: Pick<Subject, "group" | "otherGroups">,
): (string | null)[] {
  const groups = listSubjectGroups(subject);
  return groups.length > 0 ? groups : [null];
}

export function findSubjectPartNumbers({
  part,
  subject,
}: {
  part: string | null;
  subject: Pick<Subject, "partNumbers">;
}): PartNumbers | undefined {
  return subject.partNumbers?.find((entry) => entry.part === part);
}
