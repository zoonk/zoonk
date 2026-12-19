import { type ExamStructure } from "../../library/exams/blueprint-contract";

/**
 * A choice whose candidates choose how many, narrowed to the options the learner named, is their
 * whole pick: they take every option they named, so it asks nothing again.
 */
export function keepNamedPicks({
  kept,
  structure,
}: {
  kept: ReadonlySet<string>;
  structure: ExamStructure;
}): ExamStructure["choiceGroups"] {
  return structure.choiceGroups?.map((group) => {
    const options = structure.subjects.filter((subject) => subject.choiceGroup === group.name);
    const named = options.filter((subject) => kept.has(subject.name)).length;

    return group.fewest === undefined || named === options.length
      ? group
      : { ...group, fewest: Math.min(group.take, Math.max(group.fewest, named)) };
  });
}
