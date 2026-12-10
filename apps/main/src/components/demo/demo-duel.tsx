"use client";

import {
  type CheckpointActions,
  CheckpointScreen,
} from "@zoonk/learn/checkpoints/checkpoint-screen";
import { useMemo, useRef } from "react";
import { type DemoDuelStory } from "./demo-duel-story";

/**
 * A challenge graded on the device, with nothing saved: its result counts the visitor's own right
 * answers, and its result and its ✕ lead back to `back`.
 */
export function DemoDuel({ back, duel }: { back: string; duel: DemoDuelStory }) {
  const verdicts = useRef(new Map<string, boolean>());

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
    <div
      data-still-detail="[data-slot=stage-object], [data-slot=duel-band]"
      // A finished challenge's still starts at its result, past the room over it.
      data-still-top={
        duel.checkpoint.status === "completed" ? "[data-slot=stage-object] *" : undefined
      }
    >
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
