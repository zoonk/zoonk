"use client";

import { type GoalNext } from "@zoonk/core/stops/goal-next-contract";
import { type GoalTodayView } from "@zoonk/core/view-models/today/get-today";
import { useExtracted } from "next-intl";
import { useEffect, useRef } from "react";
import { Page } from "../_components/page";
import { PageHasMainAction } from "../_components/suggestion";
import { usePoll } from "../_utils/use-poll";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { useLearnAnalytics } from "../learn-context";
import { getNextStops, getUpNext } from "../session/set-stops";
import { PageWithAside } from "../shell/learn-shell";
import { useTodayAction } from "./today-action";
import {
  NO_TODAY_HOST_NOTICES,
  type TodayActions,
  type TodayHostNotices,
  TodayScreenContext,
  useTodayScreen,
} from "./today-context";
import { TodayFinished } from "./today-finished";
import { TodayHeading } from "./today-heading";
import { TODAY_ASIDE_CLASS, TODAY_MAIN_CLASS } from "./today-layout";
import { TodayNextWait } from "./today-next-wait";
import { TodayNotice } from "./today-notice";
import { TodayPathStage } from "./today-path-stage";
import { TodayPractice } from "./today-practice";
import { TodayOwnStop, TodaySet } from "./today-set";
import { TodayStatusRows } from "./today-status-rows";
import { useRereadWhenLessonsReturn } from "./use-reread-when-lessons-return";

export type { TodayHostNotices } from "./today-context";

const WRITING_REFRESH_MS = 5000;

const NOTICE_CLASS = "max-[72rem]:-mt-4";

/** A mock that's the next stop is the tile itself, so "Practice anytime" doesn't offer another. */
function isMockNext(next: GoalNext): boolean {
  return getUpNext(next)?.kind === "mock";
}

function getLessonsBeingWritten(next: GoalNext): string[] {
  return getNextStops(next).flatMap((stop) => (stop.wait === "writing" && stop.lessonId) || []);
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
    timeoutMs: Number.POSITIVE_INFINITY,
  });

  return writing && poll.status !== "failed";
}

function TodayMain() {
  const t = useExtracted();
  const { next } = useTodayScreen().today;
  const { datedMock } = next;

  if (next.status === "finished" && !datedMock) {
    return (
      <div className={TODAY_MAIN_CLASS}>
        <TodayFinished next={next} />
      </div>
    );
  }

  return (
    <section aria-label={t("Your next lessons")} className={TODAY_MAIN_CLASS}>
      <TodayHeading />
      {datedMock && <TodayOwnStop className="mt-5" stop={datedMock} />}
      {next.status !== "finished" && next.stage && next.stage.lessonsTotal > 0 && (
        <TodayPathStage className="mt-7" next={next} stage={next.stage} />
      )}
      {next.status === "study" && <TodaySet className="mt-7" next={next} />}
      {next.status === "preparing" && next.mistakes && (
        <TodayOwnStop className="mt-7" stop={next.mistakes} />
      )}
      {next.status === "preparing" && !datedMock && <TodayNextWait className="mt-5" />}
    </section>
  );
}

function TodayPage({
  aside,
  asideRef,
  banner,
  news,
}: {
  aside: React.ReactNode;
  asideRef: React.RefObject<HTMLElement | null>;
  banner: React.ReactNode;
  news: React.ReactNode;
}) {
  const t = useExtracted();
  const action = useTodayAction();

  return (
    <PageHasMainAction value={action !== null}>
      <PageWithAside
        aside={aside}
        asideClassName={TODAY_ASIDE_CLASS}
        asideLabel={t("Your progress")}
        asideRef={asideRef}
        bottomBar={action}
      >
        <Page data-slot="today">
          {banner}
          <TodayMain />
          {news}
        </Page>
      </PageWithAside>
    </PageHasMainAction>
  );
}

export function TodayScreen({
  actions,
  banner = null,
  buddy,
  lessons = false,
  mockEntry = null,
  news = null,
  notices = NO_TODAY_HOST_NOTICES,
  person,
  readAt,
  speakingEntry = null,
  today,
  unfinishedGoal = null,
}: {
  actions: TodayActions;
  /** Above the block, for what the host needs to say first, such as a reminder's other goal. */
  banner?: React.ReactNode;
  buddy: LearnBuddy | null;
  lessons?: boolean;
  mockEntry?: React.ReactNode;
  /** Under the block: something new from outside the plan, which is never next. */
  news?: React.ReactNode;
  notices?: TodayHostNotices;
  person: { image: string | null; name: string } | null;
  readAt: number;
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
    <TodayScreenContext value={{ actions, buddy, notices, person, preparing, today }}>
      <TodayPage
        aside={
          <>
            <TodayStatusRows
              notice={
                <TodayNotice className={NOTICE_CLASS} fallbackFocus={aside}>
                  {unfinishedGoal}
                </TodayNotice>
              }
            />
            <TodayPractice
              lessons={lessons}
              lessonsHref={actions.lessonsHref}
              mistakes
              mistakesHref={actions.mistakesHref}
              mockEntry={isMockNext(today.next) ? null : mockEntry}
              speakingEntry={speakingEntry}
            />
          </>
        }
        asideRef={aside}
        banner={banner}
        news={news}
      />
    </TodayScreenContext>
  );
}
