"use client";

import { type ReactNode } from "react";
import { type TestOutStart, TestOutStartLink } from "../../_components/test-out-start-link";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { useLearnAnalytics } from "../../learn-context";
import { type StoryMoment } from "../session-types";
import { type GoalNextSet, findSetStop } from "../set-stops";
import { Story, type StoryEnd, type StoryOpening } from "./story";
import { type StoryBeat, getShownBeats } from "./story-beats";
import { useStoryHost } from "./story-host";
import { type StoryScreenFacts } from "./story-screens";

/**
 * What's next in the goal, when its stop starts from Up next as it is. A lesson still being written
 * waits on the session's own screen, which follows its run and holds the wait's quiz.
 */
function getReadyNext({ goalNext }: StoryMoment): GoalNextSet | null {
  if (goalNext?.status !== "set") {
    return null;
  }

  const stop = findSetStop(goalNext, ({ key }) => key === goalNext.nextKey);
  return stop && !stop.wait ? goalNext : null;
}

/**
 * The story after a stop of the goal's set. It ends on Up next, drawn in place from what the result
 * says comes next. With nothing ready, the last Continue goes on elsewhere instead (`onContinue`).
 */
export function SessionStory({
  beats,
  buddy,
  exitHref,
  headerEnd,
  hosted = false,
  lastActions,
  lastSecondAction,
  moment,
  offer,
  onContinue,
  onStartTestOut,
  openingSound = true,
  rematch,
  renderOpening,
  secondAction,
  testedOut = false,
}: {
  beats: readonly StoryBeat[];
  buddy: LearnBuddy | null;
  exitHref: string;
  headerEnd?: ReactNode;
  hosted?: boolean;
  /** The last screen's own way on, where the host leaves by a link instead of `onContinue`. */
  lastActions?: ReactNode;
  lastSecondAction?: ReactNode;
  moment: StoryMoment;
  /** An offer to check the learner's level, after a run of easy lessons. */
  offer?: ReactNode;
  onContinue?: (moment: StoryMoment) => Promise<boolean>;
  onStartTestOut?: (chapterId: string) => Promise<TestOutStart>;
  openingSound?: boolean;
  rematch?: StoryScreenFacts["rematch"];
  /** The task's own result page, before what it earned. */
  renderOpening?: (opening: StoryOpening) => ReactNode;
  secondAction?: (beat: StoryBeat) => ReactNode;
  testedOut?: boolean;
}) {
  const host = useStoryHost();
  const { track } = useLearnAnalytics();
  const { goalId } = moment;
  const next = getReadyNext(moment);
  const renderUpNext = host?.renderUpNext;
  // After a run of easy lessons core offers the chapter's test, as one row.
  const testChapterId = onStartTestOut ? moment.testOutOffer?.chapterId : null;

  const extra = (offer || testChapterId) && (
    <>
      {offer}
      {testChapterId && onStartTestOut && (
        <TestOutStartLink onStart={() => onStartTestOut(testChapterId)} />
      )}
    </>
  );

  const renderEnd =
    renderUpNext && next && goalId
      ? (story: StoryEnd) =>
          renderUpNext({ availability: moment.held ?? null, extra, goalId, hosted, next, story })
      : undefined;

  return (
    <Story
      beats={beats}
      exitHref={exitHref}
      facts={{
        buddy,
        goalId: moment.goalId ?? moment.finishedChapter?.goalId ?? null,
        rematch,
        testedOut,
      }}
      headerEnd={headerEnd}
      hosted={hosted}
      lastActions={lastActions}
      lastSecondAction={lastSecondAction}
      lastDetail={renderEnd ? null : extra}
      live
      onDone={onContinue && (() => onContinue(moment))}
      openingSound={openingSound}
      renderEnd={renderEnd}
      renderOpening={renderOpening}
      secondAction={secondAction}
      track={track}
    />
  );
}

/**
 * A story told on the session's own screen, where a task isn't running: `live` for one just earned
 * elsewhere, and otherwise read back later (a reload, a second device, Back), opening still and
 * silent on its last screen. Without `renderEnd` its last Continue is `onDone`.
 */
export function GoalStory({
  beats,
  buddy,
  exitHref,
  goalId,
  live,
  onDone,
  renderEnd,
}: {
  beats: readonly StoryBeat[];
  buddy: LearnBuddy | null;
  exitHref: string;
  goalId: string;
  live: boolean;
  onDone: () => Promise<boolean>;
  renderEnd?: (story: StoryEnd) => ReactNode;
}) {
  const { track } = useLearnAnalytics();

  return (
    <Story
      beats={getShownBeats(beats)}
      exitHref={exitHref}
      facts={{ buddy, goalId, testedOut: false }}
      live={live}
      onDone={onDone}
      renderEnd={renderEnd}
      track={track}
    />
  );
}
