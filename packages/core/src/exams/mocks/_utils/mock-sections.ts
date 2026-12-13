import { type ExamAreaColor } from "../../exam-area-colors";
import { type MockConditions } from "../mock-contract";
import { type MockSectionView } from "../mock-view-contract";

/** Includes the easier set of unreached routed modules so early completion still grades those questions as blank. */
export function getAskedItemIds(conditions: MockConditions): { itemId: string; section: number }[] {
  return conditions.sections.flatMap((section, index) => {
    const ids =
      section.itemIds.length > 0 || !section.routing ? section.itemIds : section.routing.easier;

    return ids
      .slice(0, Math.max(section.questions, section.itemIds.length))
      .map((itemId) => ({ itemId, section: index }));
  });
}

export function getEssayItemIds(conditions: MockConditions): string[] {
  return conditions.sections.flatMap((section) => section.essays);
}

export function numberMockQuestions<Question>(questions: readonly Question[]) {
  return questions.map((question, index) => ({
    number: index + 1,
    question,
    total: questions.length,
  }));
}

export function toSectionViews({
  writtenName,
  colorFor,
  conditions,
  current,
  finished,
}: {
  writtenName: (name: string) => string;
  colorFor: ExamAreaColor;
  conditions: MockConditions;
  current: number | null;
  finished: boolean;
}): MockSectionView[] {
  return conditions.sections.map((section, index) => ({
    breakAfterMinutes: section.breakAfterMinutes ?? null,
    colorKey: section.name ? colorFor(section.name) : null,
    essays: section.essays.length,
    index,
    minutes: section.minutes,
    name:
      section.name && section.essays.length > 0 && !section.questions
        ? writtenName(section.name)
        : section.name,
    navigation: section.navigation ?? null,
    questions: section.questions,
    status: getSectionStatus({ current, finished, index }),
    tools: section.tools ?? null,
  }));
}

function getSectionStatus({
  current,
  finished,
  index,
}: {
  current: number | null;
  finished: boolean;
  index: number;
}): MockSectionView["status"] {
  if (finished || (current !== null && index < current)) {
    return "done";
  }

  return current === index ? "current" : "upcoming";
}
