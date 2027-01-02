"use client";

import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { type GoalLearnView } from "@zoonk/core/view-models/learn/get-learn";
import { type PickedStage } from "@zoonk/core/view-models/learn/learn-contract";
import { type StopOpen } from "@zoonk/learn/_components/stop-row";
import { type HomeHostRows } from "@zoonk/learn/home/home-context";
import { HomeScreen, listHomeStops } from "@zoonk/learn/home/home-screen";
import { PronunciationRow } from "@zoonk/learn/language/pronunciation-row";
import { useHearMissions } from "@zoonk/learn/missions/mission-done-context";
import { type StartStop, getFightId, getStopStarts } from "@zoonk/learn/session/set-stops";
import { currentVisit } from "@zoonk/utils/page-visit";
import { useCallback, useTransition } from "react";
import { useLearnerSite } from "../components/learn/learner-site";
import { UploadRequestClient } from "../components/learn/upload-request-client";
import { useFrameLearner } from "../components/learner/learner-seed-provider";
import { getCourseHref } from "../data/courses/course-href";
import { retryGoalRebuildAction } from "../frame/goal-status-action";
import { useRouter } from "../i18n/navigation";
import { updateFocusTestAction } from "../lib/focus-test/focus-test-controls";
import { getPlanFocusTestHref } from "../lib/focus-test/focus-test-href";
import { RebuildFollower } from "../lib/goals/rebuild-follower";
import { useReportTabMissions } from "../lib/learn/tab-missions-provider";
import { useRefreshOnPlanChange } from "../lib/learn/use-refresh-on-plan-change";
import { getLessonAgainHref } from "../lib/lessons/lesson-origin";
import { MENU_URLS } from "../lib/menu-urls";
import { getFightHref } from "../lib/session/fight-href";
import { readLessonReadiness } from "../lib/session/read-lesson-readiness";
import { readWeeklyRecap } from "../lib/session/read-weekly-recap";
import { answerHere, openingHere } from "../lib/session/tap-answer";
import { useAcceptNextLevel } from "../lib/session/use-accept-next-level";
import { useMissionLinks } from "../lib/session/use-mission-links";
import { useStopTaps } from "../lib/session/use-stop-taps";
import { getSessionHref } from "../lib/session/use-study-navigation";
import { getFocusTestActions } from "../onboarding/focus-test-client-actions";
import {
  addBackToPlanAction,
  changePlanAction,
  chooseExamOptionAction,
  decidePlanChangeAction,
} from "../plan/plan-actions";
import { CompanyLessonsNotice } from "./company-lessons-notice";
import { type HomeData } from "./home-view";
import { getStageHref } from "./stage-param";
import { usePageMissionLinks } from "./use-page-mission-links";
import { openStage, usePickedStage } from "./use-picked-stage";
import { toHostUpload, useUploadAnswer } from "./use-upload-answer";
import { writtenLessonHref } from "./written-lesson-href";

/**
 * An upload ask answered here shows its thanks while the learner stays, whatever Learn read since,
 * and one dismissed here stays away.
 */
function toHostRows({
  data: { learn, pronunciation },
  onUploadAnswered,
  onUploadDismissed,
  onUploadUnreadable,
  uploadState,
}: ReturnType<typeof useUploadAnswer> & { data: HomeData }): HomeHostRows {
  const { answered, request: upload } = toHostUpload({
    offered: learn.uploadRequest,
    state: uploadState,
  });

  return {
    pronunciation: pronunciation && (
      <PronunciationRow
        href={`/pronunciation?goal=${learn.goal.id}`}
        pronunciation={pronunciation}
      />
    ),
    uploadRequest: upload && (
      <UploadRequestClient
        answered={answered}
        onAnswered={(source) => onUploadAnswered(upload, source)}
        onDismissed={onUploadDismissed}
        onUnreadable={(source) => onUploadUnreadable(upload, source)}
        request={upload}
      />
    ),
  };
}

function useFocusTestSuggestionActions(goalId: string) {
  const router = useRouter();

  return {
    dismissFocusTest: async (): Promise<boolean> => {
      const saved = await updateFocusTestAction(goalId, { suggestion: "dismissed" });

      return saved !== null;
    },
    /** The start is the learner's press here, so the test's page opens on its first question. */
    startFocusTest: async (): Promise<boolean> => {
      const answered = await answerHere(getFocusTestActions(goalId).start(), openingHere());

      if (typeof answered === "string") {
        return answered === "left";
      }

      if (answered.answer.status === "failed") {
        return false;
      }

      router.push(getPlanFocusTestHref(goalId));
      return true;
    },
  };
}

function opensUpNext(stop: GoalStop): boolean {
  return Boolean(stop.hold) || (stop.kind === "mock" && stop.status === "todo");
}

/**
 * A written lesson, or one under way, opens its own page at once, which starts it there. One a limit
 * holds opens Up next, which says when more come back.
 */
function toStopOpen({
  learn,
  picked,
  start,
  stop,
}: {
  learn: GoalLearnView;
  picked?: PickedStage | null;
  start: StartStop;
  stop: GoalStop;
}): StopOpen {
  const { goal } = learn;

  if (opensUpNext(stop)) {
    return { href: getSessionHref({ goalId: goal.id, limit: null, stopKey: stop.key }) };
  }

  const lessonStatus = { ...learn.lessonStatus, ...picked?.lessonStatus };
  const href = writtenLessonHref({ learn: { goal, lessonStatus }, stop });
  return href ? { href, lessonWritten: true } : getStopStarts({ start, stop });
}

/** Keyed by goal where it's drawn, so a goal switch draws fresh. */
export function HomeClient({
  banner,
  data,
  news,
  picked: served,
  readAt,
  unfinishedGoal,
}: {
  banner: React.ReactNode;
  data: HomeData;
  news: React.ReactNode;
  /** Another stage, when the page's address names one. */
  picked: PickedStage | null;
  readAt: number;
  unfinishedGoal: React.ReactNode;
}) {
  const router = useRouter();
  const learner = useFrameLearner();
  const [rereading, startReread] = useTransition();
  const refresh = useCallback(() => startReread(() => router.refresh()), [router]);
  const { learn } = data;
  const { goal, userId } = learn;
  const goalId = goal.id;

  const { picked, readAhead } = usePickedStage({
    currentId: learn.road?.current?.id ?? null,
    goalId,
    readAt,
    served,
  });

  const { company, homeHref, places } = useLearnerSite();
  const taps = useStopTaps({ goalId, learner: userId, onNext: refresh });
  const focusTestActions = useFocusTestSuggestionActions(goalId);

  const missionLinks = useMissionLinks({
    goalId,
    openStop: (request) => {
      const { goalId: target, stopKey } = request;
      const stop = listHomeStops(learn).find((item) => item.key === stopKey);

      if (target !== goalId || (stop && opensUpNext(stop))) {
        router.push(getSessionHref({ goalId: target, limit: null, stopKey }));
        return Promise.resolve(true);
      }

      return taps.startStop({ ...request, fightId: stop ? getFightId(stop) : null });
    },
  });

  const pageMission = usePageMissionLinks();
  const uploadAnswer = useUploadAnswer();
  const acceptNextLevel = useAcceptNextLevel();

  useReportTabMissions({
    day: { goalId, localDate: learn.week.today },
    missions: learn.missions,
    readAt,
    userId,
  });

  const hear = useHearMissions();
  const refreshOnPlanChange = useRefreshOnPlanChange({ goalId, readAt, watch: "today" });

  return (
    <>
      {learn.rebuild === "preparing" && <RebuildFollower goalId={goalId} onSettled={refresh} />}
      <HomeScreen
        actions={{
          ...focusTestActions,
          acceptNextLevel,
          addBack: async (stopKey) => {
            const added = await hear(addBackToPlanAction(goalId, { key: stopKey, scope: "topic" }));

            return added !== null;
          },
          chooseExamOption: (input) => hear(chooseExamOptionAction(goalId, input)),
          collectionHref: MENU_URLS.collection,
          courseHref: getCourseHref,
          energyHref: places.energy,
          examHref: "/exam",
          fightHref: getFightHref,
          keepStudying: async () => {
            const here = currentVisit();

            const reply = await hear(
              changePlanAction(goalId, [{ fullCourse: true, kind: "setFullCourse" }]),
            );

            if (reply?.status === "applied" && here()) {
              refresh();
            }

            return reply?.status === "applied";
          },
          lessonAgainHref: (lessonId) => getLessonAgainHref({ lessonId, origin: "/learn" }),
          missionLinks,
          newGoalHref: company ? homeHref : "/start",
          open: (stop) => toStopOpen({ learn, picked: picked?.view, start: taps.start, stop }),
          openStage,
          pageMission,
          prepare: taps.prepare,
          readLesson: readLessonReadiness,
          readStageAhead: readAhead,
          readWeeklyRecap: company
            ? undefined
            : () => readWeeklyRecap({ goalId, weekStart: learn.week.today }),
          refresh: refreshOnPlanChange,
          reread: refresh,
          retryRebuild: () => retryGoalRebuildAction(goalId),
          skip: taps.skip,
          stageHref: getStageHref,
          startStop: taps.start,
          undoExamChoice: (changeId) =>
            decidePlanChangeAction(goalId, { changeId, status: "undone" }),
        }}
        banner={
          <>
            <CompanyLessonsNotice goalId={goalId} />
            {banner}
          </>
        }
        buddy={data.buddy}
        hostRows={toHostRows({ ...uploadAnswer, data })}
        learn={learn}
        news={news}
        person={learner.status === "ready" ? learner.summary.account : null}
        picked={picked}
        readAt={readAt}
        rereading={rereading}
        unfinishedGoal={unfinishedGoal}
      />
    </>
  );
}
