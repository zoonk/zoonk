"use client";

import {
  type CheckpointActions,
  CheckpointScreen,
} from "@zoonk/learn/checkpoints/checkpoint-screen";
import { useMemo } from "react";
import { type DemoDuelStory } from "./demo-duel-story";

/** A challenge graded on the device, with nothing saved: its result and its ✕ lead back to `back`. */
export function DemoDuel({ back, duel }: { back: string; duel: DemoDuelStory }) {
  const actions = useMemo<CheckpointActions>(
    () => ({
      answer: ({ answer, itemId }) => {
        const index = duel.checkpoint.questions.findIndex((question) => question.itemId === itemId);

        const isCorrect =
          "selectedIndex" in answer && answer.selectedIndex === duel.rightIndexes[index];

        return Promise.resolve({ isCorrect, reinforcementLessons: null, transcript: null });
      },
      finish: () => Promise.resolve(duel.completion),
    }),
    [duel],
  );

  const hrefs = useMemo(
    () => ({ challenge: () => back, continue: `${back}#goal`, exit: back }),
    [back],
  );

  return (
    <div data-still-detail="[data-slot=stage-object], [data-slot=duel-band]">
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
