"use client";

import { type CheckpointView } from "@zoonk/core/checkpoints/checkpoint-contract";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { usePreloadBaseMaps } from "../maps/base-map-store";
import { type CheckpointHrefs, CheckpointProvider } from "./checkpoint-context";
import { CheckpointDuelView } from "./checkpoint-duel-view";
import { CheckpointResultView } from "./checkpoint-result-view";
import { type CheckpointActions, useCheckpointDuel } from "./use-checkpoint-duel";

export type { CheckpointActions } from "./use-checkpoint-duel";

export function CheckpointScreen({
  actions,
  buddy,
  checkpoint,
  hrefs,
  soundsEnabled,
}: {
  actions: CheckpointActions;
  buddy?: LearnBuddy | null;
  checkpoint: CheckpointView;
  hrefs: CheckpointHrefs;
  soundsEnabled: boolean;
}) {
  usePreloadBaseMaps(checkpoint);
  const duel = useCheckpointDuel({ actions, checkpoint });

  return (
    <CheckpointProvider value={{ buddy, checkpoint, duel, hrefs, soundsEnabled }}>
      {duel.state.phase === "duel" ? <CheckpointDuelView /> : <CheckpointResultView />}
    </CheckpointProvider>
  );
}
