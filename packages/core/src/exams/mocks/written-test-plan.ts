import { MS_PER_MINUTE, MS_PER_SECOND } from "@zoonk/utils/date";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { getObjectiveSections } from "./mock-day-sections";
import { getQuestionSeconds } from "./mock-pace";
import { type MockPlan, type MockSectionPlan, outlineMock } from "./mock-plan";
import {
  type MockEssayCandidate,
  getDayWrittenParts,
  listMockWrittenRequests,
} from "./written-parts";

export function planWrittenTest({
  day,
  essays,
  structure,
}: {
  day: number | null;
  essays: readonly MockEssayCandidate[];
  structure: ExamStructure | null;
}): MockPlan {
  const { sections: paper, written } = outlineMock({ day, essays, fullLength: true, structure });
  const parts = getDayWrittenParts({ day, structure });

  const sections = paper
    .filter((section) => section.essays.length > 0)
    .map((section) => {
      if (!section.questions) {
        return section;
      }

      const count = section.essays.length;
      const { essaySeconds } = getQuestionSeconds({ ...section, essays: count });
      const first = essays.find((entry) => entry.itemId === section.essays[0]);
      const part = parts.find(({ tasks }) => tasks.some(({ key }) => key === first?.taskKey));

      return {
        essays: section.essays,
        itemIds: [],
        minutes: Math.max(1, Math.round((count * essaySeconds * MS_PER_SECOND) / MS_PER_MINUTE)),
        name: part?.name ?? section.name,
        questions: 0,
        routing: null,
        tools: section.tools,
      };
    });

  return {
    day,
    fullLength: false,
    minutes: sections.reduce((sum, section) => sum + section.minutes, 0),
    reused: 0,
    sections,
    written,
  };
}

export function outlineWrittenPrompts(input: Parameters<typeof getDayWrittenParts>[0]) {
  return getDayWrittenParts(input).flatMap((part) =>
    part.tasks.flatMap((task) =>
      Array.from({ length: task.count }, (_, slot) => ({
        itemId: `${task.key}:${slot}`,
        taskKey: task.key,
      })),
    ),
  );
}

/** The written questions of a mock that the learner's unseen prompts can't fill yet. */
export function listMissingMockWriting({
  essays,
  ...mock
}: Parameters<typeof listMockWrittenRequests>[0] & { essays: readonly MockEssayCandidate[] }) {
  return listMockWrittenRequests(mock).flatMap((request) => {
    const unseen = essays.filter((essay) => essay.taskKey === request.taskKey).length;
    return unseen < request.count ? [{ ...request, count: request.count - unseen }] : [];
  });
}

export function hasMockWriting(input: Parameters<typeof listMissingMockWriting>[0]) {
  return listMissingMockWriting(input).length === 0;
}

export function onlyObjectiveStructure(structure: ExamStructure | null): ExamStructure | null {
  if (!structure?.mock) {
    return structure;
  }

  return {
    ...structure,
    formats: structure.formats.filter((format) => format.kind !== "essay"),
    // Counted against the whole notice, since its total can include the papers this leaves out.
    mock: { ...structure.mock, sections: getObjectiveSections(structure) },
  };
}

export function bindMockWriting({
  day,
  essays,
  sections,
  structure,
}: {
  day: number | null;
  essays: readonly MockEssayCandidate[];
  sections: MockSectionPlan[];
  structure: ExamStructure | null;
}): MockSectionPlan[] | null {
  const planned = sections.flatMap((section) => section.essays);

  if (planned.length !== essays.length) {
    return null;
  }

  if (essays.length === 0) {
    return sections;
  }

  const slots = outlineWrittenPrompts({ day, structure });

  const assigned = new Map(
    slots.flatMap((slot, index) => {
      const essay = essays[index];
      return essay?.taskKey === slot.taskKey ? [[slot.itemId, essay.itemId] as const] : [];
    }),
  );

  if (planned.some((id) => !assigned.has(id))) {
    return null;
  }

  return sections.map((section) => ({
    ...section,
    essays: section.essays.flatMap((id) => assigned.get(id) ?? []),
  }));
}
