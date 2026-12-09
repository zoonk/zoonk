"use client";

import { type FinishedChapter } from "@zoonk/core/sessions/completion-contract";
import { type CompletionStory } from "@zoonk/core/sessions/completion-story-contract";
import { type ProgressCelebration } from "@zoonk/core/sessions/progress-celebration";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { type TestOutStart } from "../_components/test-out-start-link";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { useLearnAnalytics } from "../learn-context";
import { FailedMoment } from "./failed-moment";
import { PendingMoment } from "./pending-moment";
import { type StoryMoment, type StudyMomentView } from "./session-types";
import { SessionStory } from "./story/session-story";
import { Story } from "./story/story";
import { getLessonStoryBeats } from "./story/story-beats";

type LessonMomentCompletion = {
  failures: number;
  result:
    | (ProgressCelebration & {
        brainPower: number;
        finishedChapter: FinishedChapter | null;
        seconds: number;
        story?: CompletionStory;
        studyBlock: StudyMomentView | null;
      })
    | null;
  status: "failed" | "saved" | "saving";
  testedOut: boolean;
};

/**
 * A session lesson's end, inside the lesson player: nothing but the wait until the lesson is saved,
 * then its story. A lesson the session no longer holds tells its own story and goes on from there.
 */
export function LessonMoment({
  answers,
  buddy,
  completion,
  exitHref,
  headerEnd,
  lessonId,
  offer = null,
  onContinue,
  onRetry,
  onStartTestOut,
}: {
  answers: { correct: number; total: number };
  buddy: LearnBuddy | null;
  completion: LessonMomentCompletion;
  exitHref: string;
  headerEnd?: ReactNode;
  lessonId: string;
  /** An offer to check the learner's level, after a run of easy lessons. */
  offer?: ReactNode;
  onContinue: (moment?: StoryMoment) => Promise<boolean>;
  onRetry: () => void;
  onStartTestOut: (chapterId: string) => Promise<TestOutStart>;
}) {
  const t = useExtracted();
  const { track } = useLearnAnalytics();
  const { result } = completion;

  if (completion.status === "failed") {
    return <FailedMoment failures={completion.failures} onRetry={onRetry} />;
  }

  if (!result || completion.status !== "saved") {
    return <PendingMoment action={t("Continue")} />;
  }

  const beats = getLessonStoryBeats({ answers, lessonId, result });
  const moment = result.studyBlock;

  if (!moment) {
    return (
      <Story
        beats={beats}
        exitHref={exitHref}
        facts={{
          buddy,
          goalId: result.finishedChapter?.goalId ?? null,
          testedOut: completion.testedOut,
        }}
        headerEnd={headerEnd}
        hosted
        live
        onDone={() => onContinue()}
        openingSound={false}
        track={track}
      />
    );
  }

  return (
    <SessionStory
      beats={beats}
      buddy={buddy}
      exitHref={exitHref}
      headerEnd={headerEnd}
      hosted
      moment={moment}
      offer={offer}
      onContinue={onContinue}
      onStartTestOut={onStartTestOut}
      openingSound={false}
      testedOut={completion.testedOut}
    />
  );
}
