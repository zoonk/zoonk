import { normalizeString } from "@zoonk/utils/string";
import { type ExamStructure } from "./blueprint-contract";

type Subject = ExamStructure["subjects"][number];
type ChoiceGroups = NonNullable<ExamStructure["choiceGroups"]>;

function listOptions({ name, subjects }: { name: string; subjects: readonly Subject[] }): string {
  return subjects
    .filter((subject) => subject.choiceGroup === name)
    .map((subject) => normalizeString(subject.name))
    .toSorted()
    .join("\n");
}

function byName(groups: ExamStructure["choiceGroups"]): ChoiceGroups {
  return (groups ?? []).toSorted((first, second) => first.name.localeCompare(second.name));
}

/**
 * How many options each choice of the merged subjects takes. A reading that leaves a count out keeps
 * the stored one while the choice offers the same options, since a missed count would cut a
 * learner's pick to one option.
 */
export function mergeChoiceCounts({
  current,
  merged,
  next,
}: {
  current: ExamStructure;
  merged: readonly Subject[];
  next: ExamStructure;
}): { changes: { after: unknown; before: unknown; field: string }[]; choiceGroups: ChoiceGroups } {
  const names = [...new Set(merged.flatMap((subject) => subject.choiceGroup ?? []))];

  const choiceGroups = names.flatMap((name) => {
    const stated = next.choiceGroups?.find((group) => group.name === name);
    const stored = current.choiceGroups?.find((group) => group.name === name);

    const isSameChoice =
      listOptions({ name, subjects: current.subjects }) === listOptions({ name, subjects: merged });

    const group = stated ?? (isSameChoice ? stored : undefined);
    return group ? [{ name: group.name, take: group.take }] : [];
  });

  const before = byName(current.choiceGroups);
  const after = byName(choiceGroups);
  const isSame = JSON.stringify(before) === JSON.stringify(after);

  return { changes: isSame ? [] : [{ after, before, field: "choiceGroups" }], choiceGroups };
}
