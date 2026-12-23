"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { QuestionSecondAction } from "@zoonk/learn/_components/question-actions";
import { TaskActionBar, TaskActionLabel, TaskActions } from "@zoonk/learn/_components/task-layout";
import { LevelTrack } from "@zoonk/learn/speech/record-cue";
import { Button } from "@zoonk/ui/components/button";
import { MicIcon, MicOffIcon, PauseIcon, Volume2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { NoMicrophoneAction } from "./no-microphone-action";
import { type PlaySet } from "./use-play-set";

function SoundState({ set: { isAlongToTheEnd, readLevel, snapshot } }: { set: PlaySet }) {
  const t = useExtracted();
  const { isAlong, isSounding } = snapshot;

  if (isAlongToTheEnd) {
    return (
      <span className="flex flex-1">
        <MicOffIcon aria-hidden="true" className="size-6 shrink-0" />
        <span className="sr-only">{t("Microphone is off")}</span>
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
export function PlayBar({ set }: { set: PlaySet }) {
  const t = useExtracted();
  const { isAlongToTheEnd, isOpening, playAlong, session, snapshot, start } = set;
  const { stage } = snapshot;

  if (stage === "paused" || stage === "idle") {
    return (
      <TaskActionBar>
        <TaskActions
          secondary={
            isAlongToTheEnd ? null : <NoMicrophoneAction disabled={isOpening} onClick={playAlong} />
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
