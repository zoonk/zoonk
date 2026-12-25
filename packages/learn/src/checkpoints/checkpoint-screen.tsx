"use client";

import { type CheckpointView } from "@zoonk/core/checkpoints/checkpoint-contract";
import { afterPageLoad } from "@zoonk/utils/after-page-load";
import { useEffect } from "react";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { usePreloadBaseMaps } from "../maps/base-map-store";
import { createOnDemandTaskScreen } from "../shell/on-demand-task-screen";
import { CheckpointContext, type CheckpointHrefs } from "./checkpoint-context";
import { CheckpointDuelView } from "./checkpoint-duel-view";
import { checkpointResult } from "./load-checkpoint-result";
import { type CheckpointActions, useCheckpointDuel } from "./use-checkpoint-duel";

export type { CheckpointActions } from "./use-checkpoint-duel";

const ResultWhenLoaded = createOnDemandTaskScreen(checkpointResult);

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

  useEffect(() => {
    void afterPageLoad().then(() => checkpointResult.load());
  }, []);

  return (
    <CheckpointContext value={{ buddy, checkpoint, duel, hrefs, soundsEnabled }}>
      {duel.state.phase === "duel" ? (
        <CheckpointDuelView />
      ) : (
        <ResultWhenLoaded
          exitHref={hrefs.exit}
          render={({ CheckpointResultView }) => <CheckpointResultView />}
        />
      )}
    </CheckpointContext>
  );
}
