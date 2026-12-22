"use client";

import { type PlayedSet } from "@zoonk/core/library/instruments/play-contract";
import { type PlayScore } from "@zoonk/core/library/instruments/play-score-contract";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { QuestionSecondAction } from "@zoonk/learn/_components/question-actions";
import { TaskActionBar, TaskActionLabel } from "@zoonk/learn/_components/task-layout";
import { tabStorage } from "@zoonk/learn/_utils/device-storage";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useId, useState } from "react";
import { InteractiveStepLayout } from "../../components/step-layouts";
import { LessonBody, LessonQuestion } from "../../lesson/_components/lesson-step-text";
import { LESSON_PRIMARY_ID } from "../../lesson/_utils/lesson-focus";
import { exerciseDraft, replayDraft } from "../../lesson/_utils/lesson-place";
import { useLessonPlayer } from "../../lesson/lesson-player-context";
import { type LessonPlayerState } from "../../lesson/lesson-player-state";
import { LessonStepActions } from "../../lesson/lesson-step-actions";
import { useLeftHanded } from "./left-handed";
import { useMicrophoneNote } from "./microphone-note";
import { PlayBridgePicture } from "./play-bridge";
import { PLAY_WORK_KEY, type PlayStep, readPlayWork } from "./play-progress";
import { PlaySetView } from "./play-set-view";
import { type PlayWork, newPlayWork, toPlayedSet } from "./play-work";
import { PlayedStrips } from "./played-strips";
import { type PlaySet, usePlaySet } from "./use-play-set";
import { useSetWords } from "./use-set-words";

const playedKey = (stepId: string) => `zoonk:played:${stepId}`;

function savedWork(state: LessonPlayerState, stepId: string): PlayWork | null {
  return readPlayWork(exerciseDraft(state, stepId)?.work ?? replayDraft(state, stepId)?.work);
}

/** Sends the finished set once the lesson holds it, since the lesson checks the answer it holds. */
function useSendPlayed(stepId: string) {
  const { actions, state } = useLessonPlayer();
  const [played, setPlayed] = useState<PlayedSet | null>(null);
  const answer = state.answers[stepId];

  const isHeld =
    played !== null &&
    answer?.kind === "activity" &&
    JSON.stringify(answer.answer) === JSON.stringify({ kind: "played", ...played });

  const check = useEffectEvent(actions.check);

  useEffect(() => {
    if (isHeld) {
      check();
    }
  }, [isHeld]);

  return (work: PlayWork, parts: PlayScore["parts"]) => {
    const next = toPlayedSet({ parts, work });
    setPlayed(next);
    actions.selectAnswer(stepId, { answer: { kind: "played", ...next }, kind: "activity" });
  };
}

/** What was played, shown from the set's last sound: a set that couldn't be saved waits here to be sent again. */
function PlayedView({ content, score, set, stepId }: PlayStep & { set: PlaySet }) {
  const t = useExtracted();
  const words = useSetWords(score);
  const labelId = useId();
  const { actions, screen, state } = useLessonPlayer();
  const isSaved = screen.practice?.view === "debrief";
  const hasFailed = !isSaved && state.checkFailed;

  const work =
    set.snapshot.stage === "done"
      ? set.snapshot
      : readPlayWork({ [PLAY_WORK_KEY]: tabStorage.get(playedKey(stepId)) ?? "" });

  const answer = state.answers[stepId];

  const listened =
    answer?.kind === "activity" && answer.answer.kind === "played"
      ? answer.answer.listened
      : work?.listened;

  return (
    <>
      <div className="flex flex-1 flex-col" data-slot="lesson-screen">
        <InteractiveStepLayout>
          <LessonQuestion id={labelId}>
            {listened ? words.whatWasPlayed : words.playedAlong}
          </LessonQuestion>
          <PlayedStrips marks={work?.marks ?? []} score={score} />
          {content.check.kind === "explore" && <LessonBody>{content.check.explanation}</LessonBody>}
        </InteractiveStepLayout>
      </div>

      <TaskActionBar note={hasFailed && t("Something went wrong. Try again.")}>
        <LessonStepActions
          backEnabled={isSaved && screen.canGoBack}
          onBack={actions.goBack}
          secondary={
            <QuestionSecondAction
              disabled={!isSaved}
              onClick={() => {
                actions.tryAgain();
                void set.start({ again: true });
              }}
            >
              {t({
                description: "[replay] Button that plays the finished set once more.",
                id: "playSetAgain",
                message: "Again",
              })}
            </QuestionSecondAction>
          }
        >
          <EnterButton
            busy={!isSaved && !hasFailed}
            id={LESSON_PRIMARY_ID}
            onClick={isSaved ? actions.continue : actions.check}
          >
            <TaskActionLabel>{hasFailed ? t("Try again") : t("Continue")}</TaskActionLabel>
          </EnterButton>
        </LessonStepActions>
      </TaskActionBar>
    </>
  );
}

/** A lesson's set: the bridge, the playing, and what was played. */
export function PlayScreen({ content, score, stepId }: PlayStep) {
  const t = useExtracted();
  const words = useSetWords(score);
  const labelId = useId();
  const { actions, screen, state } = useLessonPlayer();
  const { isOn: isFlipped } = useLeftHanded();
  const send = useSendPlayed(stepId);
  const microphoneNote = useMicrophoneNote();
  const view = screen.practice?.view;

  const set = usePlaySet({
    onDone: (work) => {
      tabStorage.set(playedKey(stepId), JSON.stringify(work));
      send(work, score.parts);
    },
    onWork: (work, isMidPart) =>
      actions.editPractice?.(stepId, PLAY_WORK_KEY, JSON.stringify(work), isMidPart),
    score,
    work: savedWork(state, stepId) ?? newPlayWork(score),
  });

  if (view === "debrief" || set.snapshot.stage === "done") {
    return <PlayedView content={content} score={score} set={set} stepId={stepId} />;
  }

  if (view !== "bridge" || !content.practice) {
    return <PlaySetView score={score} set={set} />;
  }

  const start = (along: boolean) => {
    void set.start({ along });
    actions.startPractice();
  };

  return (
    <>
      <div className="flex flex-1 flex-col" data-slot="lesson-screen">
        <InteractiveStepLayout>
          <Eyebrow>{t("In practice")}</Eyebrow>
          <LessonQuestion id={labelId}>{content.practice.bridge.title}</LessonQuestion>
          <LessonBody>{content.practice.bridge.text}</LessonBody>
          <PlayBridgePicture isFlipped={isFlipped} score={score} />
        </InteractiveStepLayout>
      </div>

      <TaskActionBar note={microphoneNote}>
        <LessonStepActions
          backEnabled={screen.canGoBack}
          onBack={actions.goBack}
          secondary={
            <QuestionSecondAction onClick={() => start(true)}>{words.along}</QuestionSecondAction>
          }
        >
          <EnterButton id={LESSON_PRIMARY_ID} onClick={() => start(false)}>
            <TaskActionLabel>
              {t({
                description: "[start-button] Button that starts a learning activity.",
                message: "Start",
              })}
            </TaskActionLabel>
          </EnterButton>
        </LessonStepActions>
      </TaskActionBar>
    </>
  );
}
