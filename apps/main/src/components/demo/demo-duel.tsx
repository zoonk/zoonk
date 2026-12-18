"use client";

import {
  type CheckpointActions,
  CheckpointScreen,
} from "@zoonk/learn/checkpoints/checkpoint-screen";
import { useMemo, useRef } from "react";
import { type DemoDuelStory } from "./demo-duel-story";

/**
 * A challenge graded on the device, with nothing saved: its result counts the right answers, those
 * it opened with and the visitor's own, and its result and its ✕ lead back to `back`. One opened
 * already decided takes a press to finish, as the product's does.
 */
export function DemoDuel({ back, duel }: { back: string; duel: DemoDuelStory }) {
  const verdicts = useRef(
    new Map(
      duel.checkpoint.questions.flatMap((question) =>
        question.answered ? [[question.itemId, question.answered.isCorrect] as const] : [],
      ),
    ),
  );

  const decided = duel.checkpoint.questions.some((question) => question.answered);

  const actions = useMemo<CheckpointActions>(
    () => ({
      answer: ({ answer, itemId }) => {
        const index = duel.checkpoint.questions.findIndex((question) => question.itemId === itemId);

        const isCorrect =
          "selectedIndex" in answer && answer.selectedIndex === duel.rightIndexes[index];

        verdicts.current.set(itemId, isCorrect);

        return Promise.resolve({ isCorrect, reinforcementLessons: null, transcript: null });
      },
      finish: () => {
        const correct = [...verdicts.current.values()].filter(Boolean).length;
        return Promise.resolve(duel.completions[correct] ?? null);
      },
    }),
    [duel],
  );

  const hrefs = useMemo(
    () => ({ challenge: () => back, continue: `${back}#goal`, exit: back }),
    [back],
  );

  return (
    <div data-still-enter={decided ? 1 : undefined}>
      <CheckpointScreen
        actions={actions}
        buddy={null}
        checkpoint={duel.checkpoint}
        hrefs={hrefs}
        soundsEnabled={false}
      />
    </div>
  );
}
