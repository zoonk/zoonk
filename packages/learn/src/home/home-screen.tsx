"use client";

import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { type GoalLearnView } from "@zoonk/core/view-models/learn/get-learn";
import { type LearnCover } from "@zoonk/core/view-models/learn/learn-contract";
import { useExtracted } from "next-intl";
import { useEffect, useRef } from "react";
import { CoverShelf } from "../_components/cover";
import { Page } from "../_components/page";
import { isLongStop } from "../_components/stop-copy";
import { usePoll } from "../_utils/use-poll";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { useLearnAnalytics } from "../learn-context";
import { PageWithAside } from "../shell/learn-shell";
import {
  type HomeActions,
  HomeContext,
  type HomeHostRows,
  type HomePickedStage,
  useHome,
} from "./home-context";
import { NextCover } from "./home-cover";
import { HomeFinished } from "./home-finished";
import { ExamDayCover, ExamOverCover, RebuildCover } from "./home-goal-cover";
import { HOME_COLUMN_CLASS } from "./home-layout";
import { HomeAside, HomeList } from "./home-list";
import { PickedStageView } from "./home-picked-stage";
import { HomeRoad } from "./home-road";
import { StageHeading, StageRows } from "./home-stage";
import { useRereadWhenLessonsReturn } from "./use-reread-when-lessons-return";

const WRITING_REFRESH_MS = 5000;

/** Every stop the page shows: what's next, its stage's and the one offered beside them. */
export function listHomeStops({ next, quiet, stage }: GoalLearnView): GoalStop[] {
  return [next, ...(stage?.stops ?? []), quiet?.stop ?? null].filter((stop) => stop !== null);
}

/** A lesson is shown as being written only while the API confirms it; any other answer reads Learn again. */
function useLessonsBeingWritten({
  actions,
  learn,
}: {
  actions: HomeActions;
  learn: GoalLearnView;
}) {
  const lessonIds = [
    ...new Set(
      listHomeStops(learn).flatMap((stop) => (stop.wait === "writing" && stop.lessonId) || []),
    ),
  ];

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

/** What's left to study is being got ready, with no lesson yet to ask about. */
function usePlanBeingWritten({
  actions,
  learn: { cover, next },
  readAt,
}: {
  actions: HomeActions;
  learn: GoalLearnView;
  readAt: number;
}) {
  usePoll({
    active: cover === "stop" && next?.wait === "writing" && !next.lessonId,
    intervalMs: WRITING_REFRESH_MS,
    key: String(readAt),
    onPoll: actions.refresh,
    startNow: false,
    timeoutMs: Number.POSITIVE_INFINITY,
  });
}

/** What the page comes down to now, with the page's one button. */
function HomeCover({ cover }: { cover: Exclude<LearnCover, "finished"> }) {
  const { exam, next } = useHome().learn;

  switch (cover) {
    case "examDay":
      return exam && <ExamDayCover exam={exam} />;
    case "examOver":
      return <ExamOverCover resultReported={exam?.resultReported ?? false} />;
    case "rebuild":
      return <RebuildCover />;
    case "stop":
      return next && <NextCover key={next.key} stop={next} />;
    default:
      return cover satisfies never;
  }
}

function HomeStage() {
  const { cover, goal, next, road, stage } = useHome().learn;

  return (
    <>
      <StageHeading
        hasStages={road !== null}
        // A mock, a test or an essay comes before the stage's lessons, and isn't on their subject.
        subject={cover === "stop" && next && isLongStop(next) ? null : stage?.subject}
        title={stage?.title ?? goal.displayName}
      />
      {cover === "finished" ? (
        <HomeFinished />
      ) : (
        <CoverShelf>
          <HomeCover cover={cover} />
          {stage && <StageRows except={cover === "stop" ? next?.key : undefined} stage={stage} />}
        </CoverShelf>
      )}
    </>
  );
}

/**
 * "Back to Stage 11" goes with the stage it leaves, so the keyboard goes on from the mark it leads
 * to, once the road that holds it is here.
 */
function useFocusOnReturn({ currentId, pickedId }: { currentId?: number; pickedId?: number }) {
  const marks = useRef<HTMLOListElement>(null);
  const isReturning = useRef(false);

  useEffect(() => {
    if (pickedId === undefined && isReturning.current) {
      isReturning.current = false;

      // A finished goal has no current stage: the buddy is past the last one.
      const mark =
        currentId === undefined
          ? ":nth-last-child(1 of [data-stage])"
          : `[data-stage="${currentId}"]`;

      marks.current?.querySelector<HTMLElement>(`${mark} a`)?.focus({ preventScroll: true });
    }
  }, [currentId, pickedId]);

  return {
    marks,
    onReturn: () => {
      isReturning.current = true;
    },
  };
}

/** The page itself: the road, then the learner's stage or the one they picked. */
export function HomeMain({
  children,
  picked,
}: {
  /** Under the learner's own stage. */
  children?: React.ReactNode;
  picked: HomePickedStage | null;
}) {
  const { learn } = useHome();
  const road = picked?.view?.road ?? learn.road;

  const { marks, onReturn } = useFocusOnReturn({
    currentId: learn.road?.current?.id,
    pickedId: picked?.id,
  });

  return (
    <>
      {road && <HomeRoad marks={marks} picked={picked} road={road} />}
      <div className={HOME_COLUMN_CLASS}>
        {picked && road ? (
          <PickedStageView onReturn={onReturn} picked={picked} road={road} />
        ) : (
          <HomeStage />
        )}
        {!picked && children}
      </div>
    </>
  );
}

function HomePage({
  banner,
  list,
  picked,
}: {
  banner: React.ReactNode;
  list: React.ReactNode;
  picked: HomePickedStage | null;
}) {
  const t = useExtracted();

  return (
    <PageWithAside
      aside={<HomeAside />}
      asideClassName="max-[72rem]:hidden"
      asideLabel={t("Your progress")}
    >
      <Page className="gap-0" data-slot="home">
        <div className="pb-5 not-has-[>:not(template)]:hidden">{banner}</div>
        <HomeMain picked={picked}>{list}</HomeMain>
      </Page>
    </PageWithAside>
  );
}

/**
 * Learn: the road, the stage the learner is in with what's next on its cover, and what else there is
 * to do. `picked` is another stage, opened from the road or from all of them.
 */
export function HomeScreen({
  actions,
  banner = null,
  buddy,
  hostRows,
  learn,
  news = null,
  person,
  picked = null,
  readAt,
  rereading = false,
  unfinishedGoal = null,
}: {
  actions: HomeActions;
  /** Over the road, for what the host needs to say first, such as a reminder's other goal. */
  banner?: React.ReactNode;
  buddy: LearnBuddy | null;
  hostRows: HomeHostRows;
  learn: GoalLearnView;
  news?: React.ReactNode;
  person: { image: string | null; name: string } | null;
  picked?: HomePickedStage | null;
  readAt: number;
  rereading?: boolean;
  unfinishedGoal?: React.ReactNode;
}) {
  const analytics = useLearnAnalytics();
  const isLearn = picked === null;

  useEffect(() => {
    if (isLearn) {
      analytics.track({ name: "Learn Viewed" });
    }
  }, [analytics, isLearn]);

  useLessonsBeingWritten({ actions, learn });
  usePlanBeingWritten({ actions, learn, readAt });
  useRereadWhenLessonsReturn({ learn, reread: actions.reread });

  return (
    <HomeContext value={{ actions, buddy, hostRows, learn, person, rereading }}>
      <HomePage
        banner={banner}
        list={<HomeList news={news} unfinishedGoal={unfinishedGoal} />}
        picked={picked}
      />
    </HomeContext>
  );
}
