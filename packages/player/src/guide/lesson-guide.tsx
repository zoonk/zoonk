"use client";

import { playedTurns } from "@zoonk/core/lesson-player/lesson-run";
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

/** A lesson's practice, one turn at a time. */
export function LessonGuide({ step }: { step: GuidedStep }) {
  const { actions, screen, state } = useLessonPlayer();
  const { soundsEnabled } = useLessonPlayerConfig();
  const { finish, isFinishing } = useFinish(step);

  const play = useGuide({
    guide: step.guide,
    isReviewing: state.phase === "feedback",
    onFinish: finish,
    onLeaveBack: () => screen.canGoBack && actions.goBack(),
    onWork: (work, waits) =>
      actions.editPractice?.(step.id, GUIDE_WORK_KEY, JSON.stringify(work), waits),
    silent: !soundsEnabled,
    work: savedWork(state, step),
  });

  useOwnTurns(play);

  const freeWork = {
    edit: (key: string, value: string) => actions.editPractice?.(step.id, key, value, true),
    work: exerciseDraft(state, step.id)?.work,
  };

  return play && <GuidedTurn freeWork={freeWork} isBusy={isFinishing} play={play} step={step} />;
}
