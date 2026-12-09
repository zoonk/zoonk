"use client";

import { type StopKind } from "@zoonk/core/sets/set-contract";
import { type ReactNode } from "react";
import { type TestOutStart, TestOutStartLink } from "../../_components/test-out-start-link";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { useLearnAnalytics } from "../../learn-context";
import { getQueuedLesson } from "../queued-lesson";
import { type StoryMoment, type StudyBlock } from "../session-types";
import { type GoalNextSet, getSetRows } from "../set-stops";
import { Story, type StoryEnd, type StoryOpening } from "./story";
import { type StoryBeat, getShownBeats } from "./story-beats";
import { type StoryHost, useStoryHost } from "./story-host";
import { type StoryScreenFacts } from "./story-screens";

const OWN_START_SCREENS: ReadonlySet<StudyBlock["screen"]> = new Set([
  "challenge",
  "essay",
  "pattern",
]);

/**
 * Up next is drawn in place unless the next stop has a screen of its own to open on: a challenge, a
 * mock, a writing task and a mistake pattern start on theirs, and a lesson still being written
 * (or one whose writing failed) waits on the session's, which follows its run and holds the wait's
 * quiz. A cap holds the stop whatever its lesson's state, and its screen waits for nothing, so
 * that one is drawn in place too.
 */
function opensElsewhere({ availability, block }: NonNullable<StoryMoment["next"]>): boolean {
  if (OWN_START_SCREENS.has(block.screen)) {
    return true;
  }

  return availability?.status !== "limitReached" && getQueuedLesson(block) !== "ready";
}

const OWN_START_STOPS: ReadonlySet<StopKind> = new Set(["call", "essay", "mock", "trickster"]);

/** What's next in the goal, when its stop starts from Up next and has nothing to wait for. */
function getGoalNext({ goalNext }: StoryMoment): GoalNextSet | null {
  if (goalNext?.status !== "set") {
    return null;
  }

  const stop = getSetRows(goalNext).find(({ key }) => key === goalNext.nextKey);
  return stop && !stop.wait && !OWN_START_STOPS.has(stop.kind) ? goalNext : null;
}

function getNext(moment: StoryMoment) {
  return moment.sessionCompleted ? null : moment.next;
}

type RenderUpNext = NonNullable<StoryHost["renderUpNext"]>;

/** Up next drawn in place, or undefined where the last Continue goes to a screen of its own. */
function getUpNext({
  host,
  moment,
}: {
  host: StoryHost | null;
  moment: StoryMoment;
}): RenderUpNext | undefined {
  const renderGoalNext = host?.renderGoalNext;

  if (renderGoalNext) {
    const goalNext = getGoalNext(moment);
    return goalNext ? (input) => renderGoalNext({ ...input, next: goalNext }) : undefined;
  }

  const next = getNext(moment);
  return next && !opensElsewhere(next) ? host?.renderUpNext : undefined;
}

/**
 * After a run of easy lessons core offers the chapter's test; before a new chapter the next
 * lesson's can be taken. Either way it's one row, the one Today uses.
 */
function getTestChapterId(moment: StoryMoment): string | null {
  if (moment.testOutOffer) {
    return moment.testOutOffer.chapterId;
  }

  const block = getNext(moment)?.block;
  return block?.canTestOut && block.chapterId !== moment.finishedChapterId ? block.chapterId : null;
}

/**
 * The story after one of the day's tasks. It ends on Up next, drawn in place from the queue the
 * result carried. After the day's last task, or before a stop that opens on a screen of its own
 * (`opensElsewhere`), the last Continue goes there instead (`onContinue`).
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
  onContinue?: () => Promise<boolean>;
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
  const upNext = getUpNext({ host, moment });

  const testChapterId =
    onStartTestOut && (upNext || moment.testOutOffer) ? getTestChapterId(moment) : null;

  const extra = (offer || testChapterId) && (
    <>
      {offer}
      {testChapterId && onStartTestOut && (
        <TestOutStartLink
          nextChapter={!moment.testOutOffer}
          onStart={() => onStartTestOut(testChapterId)}
        />
      )}
    </>
  );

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
      lastDetail={upNext ? null : extra}
      live
      onDone={onContinue}
      openingSound={openingSound}
      renderEnd={upNext ? (story) => upNext({ extra, hosted, moment, story }) : undefined}
      renderOpening={renderOpening}
      secondAction={secondAction}
      track={track}
    />
  );
}

/**
 * A finished task's story read back later (a reload, a second device, Back): it opens on `end`,
 * still and silent, with the earned screens behind it.
 */
export function StoryReadback({
  beats,
  buddy,
  renderEnd,
  exitHref,
  goalId,
}: {
  beats: readonly StoryBeat[];
  buddy: LearnBuddy | null;
  renderEnd: (story: StoryEnd) => ReactNode;
  exitHref: string;
  goalId: string;
}) {
  const { track } = useLearnAnalytics();

  return (
    <Story
      beats={getShownBeats(beats)}
      renderEnd={renderEnd}
      exitHref={exitHref}
      facts={{ buddy, goalId, testedOut: false }}
      live={false}
      track={track}
    />
  );
}
