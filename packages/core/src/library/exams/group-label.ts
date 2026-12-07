import { listSubjectGroups } from "@zoonk/utils/exam-groups";
import { type ExamStructure } from "./blueprint-contract";

/**
 * The heading a subject is listed under: every part that tests it, in the order the notice scores
 * them, so the subjects two phases share sit together rather than under either phase alone.
 */
export function getGroupLabel({
  structure,
  subject,
}: {
  structure: Pick<ExamStructure, "mock">;
  subject: Pick<ExamStructure["subjects"][number], "group" | "otherGroups">;
}): string | null {
  const groups = listOrderedSubjectGroups({ structure, subject });
  return groups.length > 0 ? groups.join(" · ") : null;
}

export function listOrderedSubjectGroups({
  structure,
  subject,
}: {
  structure: Pick<ExamStructure, "mock">;
  subject: Pick<ExamStructure["subjects"][number], "group" | "otherGroups">;
}): string[] {
  const groups = listSubjectGroups(subject);

  if (groups.length < 2) {
    return groups;
  }

  const order = [...(structure.mock?.scoring.parts ?? []), ...(structure.mock?.sections ?? [])].map(
    ({ name }) => name,
  );

  const rank = (name: string) => (order.includes(name) ? order.indexOf(name) : order.length);

  return groups.toSorted(
    (first, second) => rank(first) - rank(second) || first.localeCompare(second),
  );
}
