import { type LessonPlace } from "@zoonk/core/lesson-player/lesson-place-contract";
import { tabStorage } from "@zoonk/learn/_utils/device-storage";
import {
  type LessonPlayerAdapters,
  type LessonRunAnswers,
} from "@zoonk/player/lesson/lesson-player-types";
import { isJsonObject } from "@zoonk/utils/json";

export type KeptVisit = { answers: LessonRunAnswers; place?: LessonPlace };

function getKey(lessonId: string): string {
  return `zoonk:tried-lesson:${lessonId}`;
}

export function readKeptVisit(lessonId: string): KeptVisit | null {
  const kept = tabStorage.getJson(getKey(lessonId));

  return isJsonObject(kept) && Array.isArray(kept.answers)
    ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only `keepVisit` writes it, and the player leaves out a screen the lesson doesn't have anymore.
      (kept as KeptVisit)
    : null;
}

/**
 * Whether the tab had this lesson when it opened. Each answer is kept as it's given, and one given now is no reason to
 * open the lesson again.
 */
export function createKeptReader(lessonId: string | null, _visit: string): () => boolean {
  const found: { isKept?: boolean } = {};

  return () => {
    found.isKept ??= lessonId !== null && readKeptVisit(lessonId) !== null;
    return found.isKept;
  };
}

/**
 * Nothing of a visitor is saved with us, so what they answered and where they are stay in this tab until the lesson
 * ends: closing it or loading the page again goes on where they were.
 */
export function keepVisit(adapters: LessonPlayerAdapters, lessonId: string): LessonPlayerAdapters {
  const keep = (changed: (before: KeptVisit) => KeptVisit) =>
    tabStorage.set(
      getKey(lessonId),
      JSON.stringify(changed(readKeptVisit(lessonId) ?? { answers: [] })),
    );

  return {
    ...adapters,
    checkStep: async (input) => {
      const outcome = await adapters.checkStep(input);

      if (outcome.status === "checked" && !input.practiceAction) {
        const { answer, stepId } = input;
        const { result } = outcome;

        keep(({ answers, ...rest }) => ({
          ...rest,
          answers: [
            ...answers,
            {
              answer,
              answeredAt: new Date().toISOString(),
              isCorrect: result.isCorrect,
              result: { ...result, answerText: "text" in answer ? answer.text : null },
              stepId,
            },
          ],
        }));
      }

      return outcome;
    },
    completeLesson: async (input) => {
      const outcome = await adapters.completeLesson(input);

      if (outcome.status === "completed") {
        tabStorage.remove(getKey(lessonId));
      }

      return outcome;
    },
    updateLessonPlace: ({ place }) => {
      keep((before) => ({ ...before, place }));
      return Promise.resolve({ status: "updated" });
    },
  };
}
