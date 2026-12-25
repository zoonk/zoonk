import { randomUUID } from "node:crypto";
import { fixLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-fix";
import { writeLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import {
  type WrittenLesson,
  type WrittenScreen,
} from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { vi } from "vitest";

const NO_USAGE = {
  inputTokenDetails: { cacheReadTokens: 0, cacheWriteTokens: 0, noCacheTokens: 0 },
  inputTokens: 0,
  outputTokenDetails: { reasoningTokens: 0, textTokens: 0 },
  outputTokens: 0,
  totalTokens: 0,
};

export function provenance(model = "openai/gpt-6-sol") {
  return {
    generatedAt: new Date().toISOString(),
    latencyMs: 1,
    model,
    promptVersion: "test-prompt",
    provider: "test",
    requestedModel: model,
    runId: randomUUID(),
    usage: {},
  };
}

export function mockDraft(lesson: WrittenLesson) {
  const draftProvenance = provenance();

  vi.mocked(writeLessonDraft).mockResolvedValueOnce({
    data: lesson,
    provenance: draftProvenance,
    systemPrompt: "",
    usage: NO_USAGE,
    userPrompt: "",
  });

  return draftProvenance;
}

export function mockFix({
  changedScreens,
  lesson,
}: {
  changedScreens: number[];
  lesson: WrittenLesson;
}) {
  const fixProvenance = provenance();

  vi.mocked(fixLessonDraft).mockResolvedValueOnce({
    data: { changedScreens, lesson },
    provenance: fixProvenance,
    systemPrompt: "",
    usage: NO_USAGE,
    userPrompt: "",
  });

  return fixProvenance;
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
