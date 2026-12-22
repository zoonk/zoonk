"use client";

import { type PlayScore } from "@zoonk/core/library/instruments/play-score-contract";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { QuestionSecondAction } from "@zoonk/learn/_components/question-actions";
import { TaskActionBar, TaskActionLabel, TaskActions } from "@zoonk/learn/_components/task-layout";
import { LevelTrack } from "@zoonk/learn/speech/record-cue";
import { Button } from "@zoonk/ui/components/button";
import { MicIcon, MicOffIcon, PauseIcon, Volume2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type PlaySet } from "./use-play-set";
import { useSetWords } from "./use-set-words";

function SoundState({ set: { problem, readLevel, snapshot } }: { set: PlaySet }) {
  const t = useExtracted();
  const { isAlong, isSounding } = snapshot;

  if (isAlong && problem) {
    return (
      <span className="text-muted-foreground flex min-w-0 flex-1 items-center gap-3 text-sm">
        <MicOffIcon aria-hidden="true" className="size-6 shrink-0" />
        {t("Microphone is off")}
      </span>
    );
  }

  return (
    <span className="flex min-w-0 flex-1 items-center gap-3 lg:me-auto lg:max-w-80">
      {isAlong || isSounding ? (
        <Volume2Icon aria-hidden="true" className="size-6 shrink-0" />
      ) : (
        <MicIcon aria-hidden="true" className="size-6 shrink-0" />
      )}
      {!isAlong && <LevelTrack live={!isSounding} readLevel={readLevel} />}
    </span>
  );
}

/** While the learner plays, the bar shows that they're heard. It asks for a press only once the set is paused. */
export function PlayBar({ score, set }: { score: PlayScore; set: PlaySet }) {
  const t = useExtracted();
  const words = useSetWords(score);
  const { isAlongToTheEnd, isOpening, playAlong, session, snapshot, start } = set;
  const { stage } = snapshot;

  if (stage === "paused" || stage === "idle") {
    return (
      <TaskActionBar>
        <TaskActions
          secondary={
            isAlongToTheEnd ? null : (
              <QuestionSecondAction disabled={isOpening} onClick={playAlong}>
                {words.along}
              </QuestionSecondAction>
            )
          }
        >
          <EnterButton busy={isOpening} onClick={() => void start({ along: isAlongToTheEnd })}>
            <TaskActionLabel>{t("Continue")}</TaskActionLabel>
          </EnterButton>
        </TaskActions>
      </TaskActionBar>
    );
  }

  return (
    <TaskActionBar>
      <TaskActions className="gap-3">
        <SoundState set={set} />
        {stage === "tuning" && (
          <QuestionSecondAction className="shrink-0 grow-0!" onClick={() => session.skipTuning()}>
            {t("Skip")}
          </QuestionSecondAction>
        )}
        <Button className="shrink-0" onClick={() => set.pause()} size="icon" variant="outline">
          <PauseIcon aria-hidden="true" />
          <span className="sr-only">{t("Pause")}</span>
        </Button>
      </TaskActions>
    </TaskActionBar>
  );
}
