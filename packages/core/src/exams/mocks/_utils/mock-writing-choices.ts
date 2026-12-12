import { type ExamStructure } from "../../../library/exams/blueprint-contract";
import { type ExamPicks } from "../../choices/exam-choices";
import { getWritingScope, writingNeedsChoice } from "../../essays/_utils/writing-scope";
import { type MockOptionView, type MockShape } from "../mock-contract";
import { getDayWrittenParts } from "../written-parts";

function listWaitingParts({
  picks,
  shape,
  structure,
}: {
  picks: ExamPicks;
  shape: Pick<MockShape, "day" | "kind">;
  structure: ExamStructure | null;
}) {
  if (!structure || (shape.kind !== "full" && shape.kind !== "written")) {
    return [];
  }

  return getDayWrittenParts({ day: shape.day, structure }).map(({ name, tasks }) => {
    const scopes = tasks.map((task) => getWritingScope({ picks, structure, task }));
    const choice = scopes.flatMap((scope) => scope.choices).filter(({ group }) => group === name);
    const labels = [...new Set(choice.map(({ subject }) => subject))];

    return {
      availability: writingNeedsChoice(scopes.flatMap((scope) => scope.missingChoices)),
      label: labels.length === 1 ? (labels[0] ?? name) : name,
      name,
    };
  });
}

export function withMockWritingAvailability({
  option,
  picks,
  structure,
}: Omit<Parameters<typeof listWaitingParts>[0], "shape"> & {
  option: MockOptionView;
}): MockOptionView {
  const parts = listWaitingParts({ picks, shape: option, structure });

  const availability = writingNeedsChoice(
    parts.flatMap((part) => part.availability?.choiceGroups ?? []),
  );

  if (!availability && parts.every(({ name, label }) => name === label)) {
    return option;
  }

  const named = new Map(parts.map((part) => [part.name, part]));

  return {
    ...option,
    ...(availability && { availability }),
    sections: option.sections?.map((section) => {
      const part = section.kind === "written" && named.get(section.name);

      return part
        ? {
            ...section,
            name: part.label,
            ...(part.availability && { availability: part.availability }),
          }
        : section;
    }),
    written: option.written.map((name) => named.get(name)?.label ?? name),
  };
}
