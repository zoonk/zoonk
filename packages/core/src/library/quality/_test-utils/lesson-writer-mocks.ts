import { fixLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-fix";
import { writeLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import {
  type WrittenLesson,
  type WrittenScreen,
} from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { taskResult } from "@zoonk/testing/task-result";
import { vi } from "vitest";

export function mockDraft(lesson: WrittenLesson) {
  const draft = taskResult(lesson);
  vi.mocked(writeLessonDraft).mockResolvedValueOnce(draft);
  return draft.provenance;
}

export function mockFix({
  changedScreens,
  lesson,
}: {
  changedScreens: number[];
  lesson: WrittenLesson;
}) {
  const fix = taskResult({ changedScreens, lesson });
  vi.mocked(fixLessonDraft).mockResolvedValueOnce(fix);
  return fix.provenance;
}

export function withScreen(
  lesson: WrittenLesson,
  index: number,
  screen: WrittenScreen,
): WrittenLesson {
  return {
    ...lesson,
    screens: lesson.screens.map((current, at) => (at === index ? screen : current)),
  };
}
