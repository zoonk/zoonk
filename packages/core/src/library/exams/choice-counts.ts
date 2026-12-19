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

/** A choice's counts as stored: no empty fixed picks, and `fewest` only below `take`. */
export function toChoiceGroup({
  fewest,
  fixedPicks,
  name,
  take,
}: ChoiceGroups[number]): ChoiceGroups[number] {
  return {
    ...(fewest !== undefined && fewest < take && { fewest }),
    ...(fixedPicks && fixedPicks.length > 0 && { fixedPicks }),
    name,
    take,
  };
}

function byName(groups: ExamStructure["choiceGroups"]): ChoiceGroups {
  return (groups ?? [])
    .map((group) => toChoiceGroup(group))
    .toSorted((first, second) => first.name.localeCompare(second.name));
}

/**
 * How many options each choice of the merged subjects takes, and which picks are fixed. A reading
 * that leaves a count or a fixed pick out keeps the stored one while the choice offers the same
 * options, since a missed count would cut a learner's pick to one option and a missed fixed pick
 * would let them study an option they can't sit with the rest.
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
    const restated = stated?.fixedPicks ?? [];
    const restatedOptions = new Set(restated.flat());
    const storedPicks = isSameChoice ? (stored?.fixedPicks ?? []) : [];
    const kept = storedPicks.filter((pick) => !pick.some((option) => restatedOptions.has(option)));

    return group ? [toChoiceGroup({ ...group, fixedPicks: [...restated, ...kept] })] : [];
  });

  const before = byName(current.choiceGroups);
  const after = byName(choiceGroups);
  const isSame = JSON.stringify(before) === JSON.stringify(after);

  return { changes: isSame ? [] : [{ after, before, field: "choiceGroups" }], choiceGroups };
}
