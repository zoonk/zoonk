"use client";

import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { type GoalLearnView } from "@zoonk/core/view-models/learn/get-learn";
import { type PickedStage } from "@zoonk/core/view-models/learn/learn-contract";
import { buttonVariants } from "@zoonk/ui/components/button";
import { ChevronLeftIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect } from "react";
import { Page } from "../_components/page";
import { Road } from "../_components/road";
import { toRoadStages } from "../_components/road-view";
import { StageLesson, StageLessons } from "../_components/stage-lessons";
import { useStopTitle } from "../_components/stop-copy";
import { usePoll } from "../_utils/use-poll";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { usePathStageName } from "../journey/path-stage-row";
import { useLearnAnalytics } from "../learn-context";
import { LearnLink } from "../learn-link";
import { getStopKind } from "../session/set-stops";
import { PageWithAside } from "../shell/learn-shell";
import { type HomeActions, HomeContext, type HomeHostRows, useHome } from "./home-context";
import { NextCover } from "./home-cover";
import { ExamDayCover, ExamOverCover, FinishedCover, RebuildCover } from "./home-goal-cover";
import { HOME_COLUMN_CLASS, HOME_ROAD_CLASS } from "./home-layout";
import { HomeAside, HomeList } from "./home-list";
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

/** The exam's eve and its day are the cover's, which says the day. */
const LAST_COUNTED_DAY = 2;

function HomeRoad({ picked }: { picked: PickedStage | null }) {
  const { actions, buddy, learn } = useHome();
  const road = picked?.road ?? learn.road;

  if (!road) {
    return null;
  }

  const current = road.current?.id;
  const daysLeft = learn.countdown?.daysLeft ?? 0;

  return (
    <Road
      buddy={buddy}
      className={HOME_ROAD_CLASS}
      daysLeft={daysLeft >= LAST_COUNTED_DAY ? daysLeft : undefined}
      hrefFor={({ id }) => actions.stageHref(id === current ? null : Number(id))}
      seen={picked?.stage.id ?? undefined}
      stages={toRoadStages(road)}
      total={road.total}
    />
  );
}

/** What the page comes down to now, with the page's one button. */
function HomeCover() {
  const { learn } = useHome();
  const { cover, exam, next } = learn;

  switch (cover) {
    case "examDay":
      return exam && <ExamDayCover exam={exam} />;
    case "examOver":
      return <ExamOverCover resultReported={exam?.resultReported ?? false} />;
    case "finished":
      return <FinishedCover />;
    case "rebuild":
      return <RebuildCover />;
    case "stop":
      return next && <NextCover key={next.key} stop={next} />;
    default:
      return cover satisfies never;
  }
}

/** The fights a finished goal still has to win, each by the stage it follows. */
function FightsLeft() {
  const { actions, learn } = useHome();
  const title = useStopTitle();
  const stageName = usePathStageName();
  const fights = learn.finished?.fights ?? [];

  return (
    fights.length > 0 && (
      <StageLessons>
        {fights.map((stop) => (
          <StageLesson
            detail={stop.stage ? stageName(stop.stage) : undefined}
            key={stop.key}
            kind={getStopKind(stop)}
            // A fight that was lost or put off is as free to start as the rest.
            open={actions.open({ ...stop, status: stop.status === "active" ? "active" : "todo" })}
            picture={null}
            title={title(stop)}
          />
        ))}
      </StageLessons>
    )
  );
}

function HomeStage() {
  const { cover, goal, next, road, stage } = useHome().learn;

  return (
    <>
      <StageHeading
        hasStages={road !== null}
        subject={stage?.subject}
        title={stage?.title ?? goal.displayName}
      />
      <HomeCover />
      {stage && <StageRows except={cover === "stop" ? next?.key : undefined} stage={stage} />}
      <FightsLeft />
    </>
  );
}

function BackToStage({ number }: { number: number }) {
  const t = useExtracted();
  const { actions } = useHome();

  return (
    <LearnLink
      className={buttonVariants({ className: "mt-2 self-center", size: "lg", variant: "outline" })}
      href={actions.stageHref(null)}
    >
      <ChevronLeftIcon aria-hidden="true" data-icon="inline-start" />
      {t({
        description:
          "On another stage of the learner's plan: goes back to the stage they're in, by its number.",
        message: "Back to Stage {number, number}",
        values: { number },
      })}
    </LearnLink>
  );
}

/** Another stage: its lessons, each one free to start, and the way back to the learner's own. */
function PickedStageView({ picked: { road, stage } }: { picked: PickedStage }) {
  return (
    <>
      <StageHeading hasStages subject={stage.subject} title={stage.title} />
      <StageRows stage={stage} />
      {road.current && <BackToStage number={road.current.number} />}
    </>
  );
}

/** The page itself: the road, then the learner's stage or the one they picked. */
export function HomeMain({
  children,
  picked,
}: {
  /** Under the learner's own stage. */
  children?: React.ReactNode;
  picked: PickedStage | null;
}) {
  return (
    <>
      <HomeRoad picked={picked} />
      <div className={HOME_COLUMN_CLASS}>
        {picked ? <PickedStageView picked={picked} /> : <HomeStage />}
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
  picked: PickedStage | null;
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
  picked?: PickedStage | null;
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
    <HomeContext value={{ actions, buddy, hostRows, learn, rereading }}>
      <HomePage
        banner={banner}
        list={<HomeList news={news} unfinishedGoal={unfinishedGoal} />}
        picked={picked}
      />
    </HomeContext>
  );
}
