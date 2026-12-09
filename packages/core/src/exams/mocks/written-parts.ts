import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { withoutImplausibleWrittenCounts } from "../../library/exams/written-grading";
import { getSectionName, listWrittenTasks } from "../../library/exams/written-tasks";
import { namesMatch } from "../_utils/name-match";
import { type MockSectionPlan } from "./mock-plan";

export const PRACTICE_MINUTES_PER_ANSWER = 60;

type MockWrittenTask = ReturnType<typeof listWrittenTasks>[number];

export type MockWrittenPart = { minutes: number | null; name: string; tasks: MockWrittenTask[] };

export type MockDayWrittenPart = Omit<MockWrittenPart, "tasks"> & {
  asked: boolean;
  tasks: { count: number | null; description: string }[];
};

export type MockEssayCandidate = { itemId: string; taskKey: string };

type WrittenPlacement = { essays: string[]; joins: number | null; part: MockWrittenPart };

export function getDayWrittenParts({
  day,
  structure,
}: {
  day: number | null;
  structure: ExamStructure | null;
}): MockWrittenPart[] {
  const writtenTasks = listWrittenTasks({
    day,
    structure: structure && withoutImplausibleWrittenCounts(structure),
  });

  return [...Map.groupBy(writtenTasks, (task) => task.section)].map(([name, tasks]) => ({
    minutes: tasks[0]?.minutes ?? null,
    name,
    tasks,
  }));
}

export function listWrittenRequests(input: Parameters<typeof getDayWrittenParts>[0]) {
  return getDayWrittenParts(input).flatMap((part) =>
    part.tasks.map((task) => ({ count: task.count, taskKey: task.key, unit: "answer" as const })),
  );
}

/** Only the written test and the whole exam day sit written questions. */
export function listMockWrittenRequests({
  shape,
  structure,
}: {
  shape: { day: number | null; kind: string };
  structure: ExamStructure | null;
}) {
  return shape.kind === "written" || shape.kind === "full"
    ? listWrittenRequests({ day: shape.day, structure })
    : [];
}

export function countPartEssays(part: MockWrittenPart): number {
  return part.tasks.reduce((sum, task) => sum + task.count, 0);
}

function findJoinedSection({
  objectiveNames,
  part,
}: {
  objectiveNames: readonly (string | null)[];
  part: MockWrittenPart;
}): { joins: number | null } {
  if (part.minutes) {
    return { joins: null };
  }

  const paper = part.tasks[0]?.paper ?? part.name;
  const named = objectiveNames.findIndex((name) => name !== null && namesMatch(paper, name));
  const joins = named === -1 ? objectiveNames.length - 1 : named;

  return { joins: joins < 0 ? null : joins };
}

function pickPartPrompts({
  candidates,
  part,
  used,
}: {
  candidates: readonly MockEssayCandidate[];
  part: MockWrittenPart;
  used: Set<string>;
}): string[] {
  const picked = new Set<string>();

  for (const task of part.tasks) {
    const own = new Set<string>();

    for (const candidate of candidates) {
      if (
        candidate.taskKey === task.key &&
        !used.has(candidate.itemId) &&
        !picked.has(candidate.itemId)
      ) {
        own.add(candidate.itemId);
      }

      if (own.size === task.count) {
        break;
      }
    }

    if (own.size !== task.count) {
      return [];
    }

    own.forEach((id) => picked.add(id));
  }

  picked.forEach((id) => used.add(id));
  return [...picked];
}

function placeWrittenParts({
  day,
  essays,
  fullLength,
  objectiveNames,
  structure,
}: {
  day: number | null;
  essays: readonly MockEssayCandidate[];
  fullLength: boolean;
  objectiveNames: readonly (string | null)[];
  structure: ExamStructure | null;
}): { parts: MockDayWrittenPart[]; placed: WrittenPlacement[] } {
  if (!fullLength) {
    return { parts: [], placed: [] };
  }

  const parts = getDayWrittenParts({ day, structure });
  const used = new Set<string>();

  const placed = parts.flatMap((part): WrittenPlacement[] => {
    const seat = findJoinedSection({ objectiveNames, part });
    const picked = pickPartPrompts({ candidates: essays, part, used });

    return picked.length === countPartEssays(part)
      ? [{ essays: picked, joins: seat.joins, part }]
      : [];
  });

  return {
    parts: parts.map((part) => ({
      asked: placed.some((placement) => placement.part === part),
      minutes: part.minutes,
      name: part.name,
      tasks: part.tasks.map(({ count, description }) => ({ count, description })),
    })),
    placed,
  };
}

export function withWrittenParts({
  day,
  essays,
  fullLength,
  sections,
  structure,
}: {
  day: number | null;
  essays: readonly MockEssayCandidate[];
  fullLength: boolean;
  sections: MockSectionPlan[];
  structure: ExamStructure | null;
}): { sections: MockSectionPlan[]; written: MockDayWrittenPart[] } {
  const { parts, placed } = placeWrittenParts({
    day,
    essays,
    fullLength,
    objectiveNames: sections.map((section) => section.name),
    structure,
  });

  const joined = sections.map((section, index) => ({
    ...section,
    essays: placed
      .filter((placement) => placement.joins === index)
      .flatMap((placement) => placement.essays),
  }));

  const sourceOf = (name: string) =>
    (structure?.mock?.sections ?? []).find(
      (section) => section.day === day && getSectionName(section) === name,
    );

  const own = placed.flatMap((placement): MockSectionPlan[] =>
    placement.joins === null
      ? [
          {
            breakAfterMinutes: sourceOf(placement.part.name)?.breakAfterMinutes ?? null,
            essays: placement.essays,
            itemIds: [],
            minutes:
              placement.part.minutes ??
              countPartEssays(placement.part) * PRACTICE_MINUTES_PER_ANSWER,
            name: placement.part.name,
            questions: 0,
            routing: null,
            tools: sourceOf(placement.part.name)?.tools ?? null,
          },
        ]
      : [],
  );

  return { sections: [...joined, ...own], written: parts };
}
