import { type StudySessionBlock } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { hasSameContent } from "./_utils/day-block-content";
import { readSayItLesson, toBlockPayload, toStoredSayItLesson } from "./block-payload";
import { type PlannedBlock } from "./session-builder";

function practice(stepId?: string, replacesItemIds = ["b", "c"]): PlannedBlock {
  const sayIt = stepId
    ? {
        lesson: toStoredSayItLesson(
          readSayItLesson({
            lesson: {
              language: "en",
              lessonId: "lesson",
              level: "beginner",
              step: { content: {}, id: stepId, kind: "spokenAnswer" },
              targetLanguage: "es",
            },
            replacesItemIds,
            skillId: "skill",
            source: "due",
          }),
        ),
        replacesItemIds,
        skillId: "skill",
        source: "due" as const,
      }
    : undefined;

  return {
    canDo: null,
    estimatedMinutes: 6,
    kind: "practice",
    lessonId: null,
    payload: toBlockPayload({ itemIds: ["a", "b", "c"], sayIt }),
  };
}

describe(hasSameContent, () => {
  it.each([false, true])(
    "refreshes unopened practice when its say-it changes, anyOrder %s",
    (anyOrder) => {
      const original = practice("say-one");

      const replaced: StudySessionBlock[] = [
        {
          ...original,
          brainPower: 0,
          completedAt: null,
          createdAt: new Date(0),
          finishedOn: null,
          id: "block",
          position: 0,
          sessionId: "session",
          startedAt: null,
          status: "pending",
          updatedAt: new Date(0),
        },
      ];

      const same = (planned: PlannedBlock) =>
        hasSameContent({ anyOrder, planned: [planned], replaced });

      expect(same(practice("say-one"))).toBe(true);
      expect(same(practice())).toBe(false);
      expect(same(practice("say-two"))).toBe(false);
      expect(same(practice("say-one", ["a", "b"]))).toBe(false);
    },
  );
});
