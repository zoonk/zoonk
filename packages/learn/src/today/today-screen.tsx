"use client";

import { type MistakeAvailability } from "@zoonk/core/mistakes/contract";
import { type GoalNext } from "@zoonk/core/sets/set-contract";
import { type GoalTodayView } from "@zoonk/core/view-models/today/get-today";
import { useExtracted } from "next-intl";
import { useEffect, useRef } from "react";
import { Page } from "../_components/page";
import { PageHasMainAction } from "../_components/suggestion";
import { usePoll } from "../_utils/use-poll";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { useLearnAnalytics } from "../learn-context";
import { PageWithAside } from "../shell/learn-shell";
import { useTodayAction } from "./today-action";
import {
  NO_TODAY_HOST_NOTICES,
  type TodayActions,
  type TodayHostNotices,
  TodayScreenProvider,
  useTodayScreen,
} from "./today-context";
import { TodayFinished } from "./today-finished";
import { TodayHeading } from "./today-heading";
import { TODAY_ASIDE_CLASS, TODAY_MAIN_CLASS } from "./today-layout";
import { TodayNextWait } from "./today-next-wait";
import { TodayNotice } from "./today-notice";
import { TodayPractice } from "./today-practice";
import { TodaySet } from "./today-set";
import { TodayStatusRows } from "./today-status-rows";
import { useRereadWhenLessonsReturn } from "./use-reread-when-lessons-return";

export type { TodayHostNotices } from "./today-context";

const WRITING_REFRESH_MS = 5000;

/** An ask for lessons this long without a change has nobody writing it. */
const WRITING_STALE_AFTER_MS = 900_000;

/** Outlasts a learner's ask for lessons' outlines, so a screen left open reads Today again once it lapses. */
const WRITING_WAIT_MS = WRITING_STALE_AFTER_MS + WRITING_REFRESH_MS;
const NO_MISTAKES: MistakeAvailability = { ready: 0 };

const NOTICE_CLASS = "max-[72rem]:-mt-4";

const ASIDE_LEAD_CLASS = "min-[72rem]:order-first";

/** A mock that's the next stop is the tile itself, so "Practice anytime" doesn't offer another. */
function isMockNext(next: GoalNext): boolean {
  return (
    next.status === "set" &&
    next.set.stops.some((stop) => stop.key === next.nextKey && stop.kind === "mock")
  );
}

function getLessonsBeingWritten(next: GoalNext): string[] {
  return next.status === "set"
    ? next.set.stops.flatMap((stop) => (stop.wait === "writing" && stop.lessonId) || [])
    : [];
}

/** A row says a lesson is being written only while the API confirms it; any other answer reads Today again. */
function useLessonsBeingWritten({ actions, next }: { actions: TodayActions; next: GoalNext }) {
  const lessonIds = getLessonsBeingWritten(next);

  usePoll({
    active: lessonIds.length > 0,
    intervalMs: WRITING_REFRESH_MS,
    key: lessonIds.join(","),
    onPoll: async (signal) => {
      const reads = await Promise.all(lessonIds.map((lessonId) => actions.readLesson(lessonId)));

      if (!signal.aborted && reads.some((read) => read && read.status !== "generating")) {
        actions.reread();
      }
    },
    timeoutMs: Number.POSITIVE_INFINITY,
  });
}

/** Whether the next lessons are on their way: a wait that ran out asks for them again. */
function useNextLessonsPreparing({
  actions,
  next,
  readAt,
}: {
  actions: TodayActions;
  next: GoalNext;
  readAt: number;
}): boolean {
  const writing = next.status === "preparing" && next.writing;

  const poll = usePoll({
    active: writing,
    intervalMs: WRITING_REFRESH_MS,
    key: String(readAt),
    onPoll: actions.refresh,
    startNow: false,
    timeoutMs: WRITING_WAIT_MS,
  });

  return writing && poll.status !== "failed" && poll.status !== "timedOut";
}

function TodayMain() {
  const t = useExtracted();
  const { next } = useTodayScreen().today;

  if (next.status === "finished") {
    return (
      <div className={TODAY_MAIN_CLASS}>
        <TodayFinished offer={next.offer} />
      </div>
    );
  }

  return (
    <section aria-label={t("Your next lessons")} className={TODAY_MAIN_CLASS}>
      <TodayHeading />
      {next.status === "set" ? (
        <TodaySet className="mt-7" next={next} />
      ) : (
        <TodayNextWait className="mt-5" />
      )}
    </section>
  );
}

function TodayPage({
  aside,
  asideRef,
  banner,
}: {
  aside: React.ReactNode;
  asideRef: React.RefObject<HTMLElement | null>;
  banner: React.ReactNode;
}) {
  const t = useExtracted();
  const action = useTodayAction();

  return (
    <PageHasMainAction value={action !== null}>
      <PageWithAside
        aside={aside}
        asideClassName={TODAY_ASIDE_CLASS}
        asideLabel={t("Your week")}
        asideRef={asideRef}
        bottomBar={action}
      >
        <Page data-slot="today">
          {banner}
          <TodayMain />
        </Page>
      </PageWithAside>
    </PageHasMainAction>
  );
}

export function TodayScreen({
  actions,
  banner = null,
  buddy,
  completedLessons = false,
  examOver = false,
  mistakes = NO_MISTAKES,
  mockEntry = null,
  notices = NO_TODAY_HOST_NOTICES,
  readAt,
  savedLessons = false,
  speakingEntry = null,
  today,
  unfinishedGoal = null,
}: {
  actions: TodayActions;
  /** Above the set, for what the host needs to say first, such as a reminder's other goal. */
  banner?: React.ReactNode;
  buddy: LearnBuddy | null;
  completedLessons?: boolean;
  examOver?: boolean;
  mistakes?: MistakeAvailability;
  mockEntry?: React.ReactNode;
  notices?: TodayHostNotices;
  /** Each new read waits a full window again, for whatever it shows waiting. */
  readAt: number;
  savedLessons?: boolean;
  speakingEntry?: React.ReactNode;
  today: GoalTodayView;
  /** A goal the learner typed and hasn't confirmed, offered with the page's notice. */
  unfinishedGoal?: React.ReactNode;
}) {
  const analytics = useLearnAnalytics();
  const aside = useRef<HTMLElement>(null);

  useEffect(() => {
    analytics.track({ name: "Today Viewed" });
  }, [analytics]);

  useLessonsBeingWritten({ actions, next: today.next });
  useRereadWhenLessonsReturn({ reread: actions.reread, today });

  const preparing = useNextLessonsPreparing({ actions, next: today.next, readAt });

  return (
    <TodayScreenProvider value={{ actions, buddy, examOver, notices, preparing, today }}>
      <TodayPage
        aside={
          <>
            <TodayStatusRows
              className={ASIDE_LEAD_CLASS}
              notice={
                <TodayNotice className={NOTICE_CLASS} fallbackFocus={aside}>
                  {unfinishedGoal}
                </TodayNotice>
              }
            />
            <TodayPractice
              completedLessons={completedLessons}
              completedLessonsHref={actions.completedLessonsHref}
              mistakes={mistakes}
              mistakesHref={actions.mistakesHref}
              mockEntry={isMockNext(today.next) ? null : mockEntry}
              savedLessons={savedLessons}
              savedLessonsHref={actions.savedLessonsHref}
              speakingEntry={speakingEntry}
            />
          </>
        }
        asideRef={aside}
        banner={banner}
      />
    </TodayScreenProvider>
  );
}
