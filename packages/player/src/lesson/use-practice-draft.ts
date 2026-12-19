import { activityAnswerSchema } from "@zoonk/core/library/activities/activity-answer-schema";
import { deviceStorage } from "@zoonk/learn/_utils/device-storage";
import { type Dispatch, useLayoutEffect, useRef } from "react";
import { z } from "zod";
import { type LessonScreen } from "./lesson-player-screen";
import { type LessonPlayerAction, type LessonPlayerState } from "./lesson-player-state";

const draft = z.object({
  answer: activityAnswerSchema
    .refine((value) => value.kind === "inputs" || value.kind === "numeric")
    .nullable(),
  shown: z.int().nonnegative(),
});

export function usePracticeDraft({
  state,
  screen,
  learnerId,
  dispatch,
}: {
  state: LessonPlayerState;
  screen: LessonScreen;
  learnerId: string | null;
  dispatch: Dispatch<LessonPlayerAction>;
}) {
  const opened = useRef<string | null>(null);
  const { practice, step } = screen;

  const key =
    learnerId && practice && step
      ? `practice:${learnerId}:${state.lessonId}:${step.id}:${practice.round}`
      : null;

  const selected = step && state.answers[step.id];
  const answer = selected?.kind === "activity" ? selected.answer : null;
  const shown = step ? (state.revealed[step.id] ?? 0) : 0;
  const place = state.resumedPlace;

  useLayoutEffect(() => {
    if (!key || !step || !practice) {
      return;
    }

    if (practice.view === "debrief") {
      deviceStorage.remove(key);
      return;
    }

    if (practice.view !== "exercise" || state.phase !== "playing") {
      return;
    }

    if (opened.current !== key) {
      opened.current = key;

      if (
        place?.stepId === step.id &&
        place.view === "exercise" &&
        place.round === practice.round &&
        !answer
      ) {
        const saved = draft.safeParse(deviceStorage.getJson(key));

        if (saved.success) {
          dispatch({ ...saved.data, stepId: step.id, type: "practiceRestored" });
          return;
        }
      }
    }

    deviceStorage.set(
      key,
      JSON.stringify({
        answer: answer?.kind === "inputs" || answer?.kind === "numeric" ? answer : null,
        shown,
      }),
    );
  }, [key, step, practice, place, answer, shown, state.phase, dispatch]);
}
