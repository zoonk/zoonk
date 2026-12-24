"use client";

import { type LessonStepAnswer } from "@zoonk/core/lesson-player/contract";
import { playedTurns } from "@zoonk/core/lesson-player/lesson-run";
import { useStoryHost } from "@zoonk/learn/session/story/story-host";
import { useEffect, useEffectEvent, useState } from "react";
import { exerciseDraft } from "../lesson/_utils/lesson-place";
import { useLessonPlayer, useLessonPlayerConfig } from "../lesson/lesson-player-context";
import { useLessonInteraction } from "../lesson/lesson-player-interaction";
import { type LessonPlayerState } from "../lesson/lesson-player-state";
import { GuideScreen } from "./guide-screen";
import {
  GUIDE_WORK_KEY,
  type GuideWork,
  type GuidedStep,
  fromPlayedTurns,
  readGuideWork,
  toPlayedTurns,
} from "./guide-work";
import { type GuidePlay, useGuide } from "./use-guide";
import { useSceneInView } from "./use-scene-in-view";

function savedWork(state: LessonPlayerState, step: GuidedStep): GuideWork {
  const turns = playedTurns(state.answers[step.id]);

  return turns
    ? fromPlayedTurns(step.guide, turns)
    : readGuideWork(exerciseDraft(state, step.id)?.work, step.guide);
}

/** Sends the practice once the lesson holds its answer, then goes on: its last press is one press. */
function useFinish(step: GuidedStep) {
  const { actions, state } = useLessonPlayer();
  const [isFinishing, setIsFinishing] = useState(false);
  const isHeld = state.answers[step.id] !== undefined && state.phase === "playing";
  const isChecked = step.id in state.results && state.phase === "feedback";
  const check = useEffectEvent(actions.check);
  const goOn = useEffectEvent(actions.continue);

  useEffect(() => {
    if (isFinishing && isHeld) {
      check();
    }
  }, [isFinishing, isHeld]);

  useEffect(() => {
    if (isFinishing && isChecked) {
      goOn();
    }
  }, [isChecked, isFinishing]);

  return {
    finish: (work: GuideWork) => {
      if (isChecked) {
        actions.continue();
        return;
      }

      setIsFinishing(true);
      actions.selectAnswer(step.id, { answer: toPlayedTurns(step.guide, work), kind: "activity" });
    },
    isFinishing: isFinishing && !isChecked,
  };
}

/** Arrow keys and swipes go through the practice's turns before they leave it. */
function useOwnTurns(play: GuidePlay | null) {
  const { setOwnTurns } = useLessonInteraction();

  const back = useEffectEvent(() => {
    if (!play || play.index === 0) {
      return false;
    }

    play.back();
    return true;
  });

  const forward = useEffectEvent(() => {
    if (!play?.progress.isDone || (play.isLast && !play.isPast)) {
      return false;
    }

    play.next();
    return true;
  });

  useEffect(() => {
    setOwnTurns({ back: () => back(), forward: () => forward() });
    return () => setOwnTurns(null);
  }, [setOwnTurns]);
}

function GuidedTurn(props: React.ComponentProps<typeof GuideScreen>) {
  useSceneInView(props.play);
  return <GuideScreen {...props} />;
}

/** A practice's turns, over the work the lesson or the notebook keeps for them. */
function Guide({
  isBusy,
  isReviewing = false,
  onFinish,
  saveError,
  silent,
  step,
}: {
  isBusy: boolean;
  isReviewing?: boolean;
  onFinish: (work: GuideWork) => void;
  saveError?: React.ReactNode;
  silent: boolean;
  step: GuidedStep;
}) {
  const { actions, screen, state } = useLessonPlayer();

  const play = useGuide({
    guide: step.guide,
    isReviewing: isReviewing || state.phase === "feedback",
    onFinish,
    onLeaveBack: screen.canGoBack ? actions.goBack : null,
    onWork: (work, waits) =>
      actions.editPractice?.(step.id, GUIDE_WORK_KEY, JSON.stringify(work), waits),
    silent,
    work: savedWork(state, step),
  });

  useOwnTurns(play);

  const freeWork = {
    edit: (key: string, value: string) => actions.editPractice?.(step.id, key, value, true),
    work: exerciseDraft(state, step.id)?.work,
  };

  return (
    play && (
      <GuidedTurn
        freeWork={freeWork}
        isBusy={isBusy}
        play={play}
        saveError={saveError}
        step={step}
      />
    )
  );
}

/** The turns before a practice's tool, to read again. */
function beforeTool(step: GuidedStep): GuidedStep {
  const turns = step.guide.turns.filter(({ move }) => move.kind !== "tool");
  return { ...step, guide: { ...step.guide, turns } };
}

/** A lesson's practice, one turn at a time. */
export function LessonGuide({ step }: { step: GuidedStep }) {
  const { soundsEnabled } = useLessonPlayerConfig();
  const { leaveStory } = useLessonPlayer().screen;
  const { finish, isFinishing } = useFinish(step);

  return leaveStory ? (
    <Guide isBusy={false} isReviewing onFinish={leaveStory} silent step={beforeTool(step)} />
  ) : (
    <Guide isBusy={isFinishing} onFinish={finish} silent={!soundsEnabled} step={step} />
  );
}

/** A missed practice in the notebook, which asks only its missed turns and then goes on. */
export function NotebookGuide({
  isBusy,
  onCheck,
  saveError,
  step,
}: {
  isBusy: boolean;
  onCheck: (answer: LessonStepAnswer) => void;
  saveError: React.ReactNode;
  step: GuidedStep;
}) {
  const host = useStoryHost();

  return (
    <Guide
      isBusy={isBusy}
      onFinish={(work) => onCheck({ answer: toPlayedTurns(step.guide, work), kind: "activity" })}
      saveError={saveError}
      silent={!host?.soundsEnabled}
      step={step}
    />
  );
}
