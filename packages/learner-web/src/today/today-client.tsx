"use client";
import { type GoalNext, type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { type GoalTodayView } from "@zoonk/core/view-models/today/get-today";
import { type StopOpen } from "@zoonk/learn/_components/stop-row";
import { SpeakingPracticeRow } from "@zoonk/learn/language/exam-speaking/speaking-practice-row";
import { PronunciationNotice } from "@zoonk/learn/language/today/language-today-section";
import { useHearMissions } from "@zoonk/learn/missions/mission-done-context";
import { MockEntryRow } from "@zoonk/learn/mock/mock-entry";
import {
  type StartStop,
  getFightId,
  getNextStops,
  getStopStarts,
} from "@zoonk/learn/session/set-stops";
import { TodayChangeNotice } from "@zoonk/learn/today/today-change-notice";
import { type TodayHostNotices, TodayScreen } from "@zoonk/learn/today/today-screen";
import { currentVisit } from "@zoonk/utils/page-visit";
import { useCallback, useState } from "react";
import { useLearnerSite } from "../components/learn/learner-site";
import { UploadRequestClient } from "../components/learn/upload-request-client";
import { useFrameLearner } from "../components/learner/learner-seed-provider";
import { getCourseHref } from "../data/courses/course-href";
import { retryGoalRebuildAction, setGoalStatusAction } from "../frame/goal-status-action";
import { useRouter } from "../i18n/navigation";
import { updateFocusTestAction } from "../lib/focus-test/focus-test-controls";
import { getPlanFocusTestHref } from "../lib/focus-test/focus-test-href";
import { RebuildFollower } from "../lib/goals/rebuild-follower";
import { useReportTabMissions } from "../lib/learn/tab-missions-provider";
import { useRefreshOnPlanChange } from "../lib/learn/use-refresh-on-plan-change";
import { getLessonAgainHref } from "../lib/lessons/lesson-origin";
import { getMenu } from "../lib/menu";
import { MOCK_ENTRY_HREFS } from "../lib/mocks/mock-entry-hrefs";
import { readLessonReadiness } from "../lib/session/read-lesson-readiness";
import { readWeeklyRecap } from "../lib/session/read-weekly-recap";
import { answerHere, openingHere } from "../lib/session/tap-answer";
import { useAcceptNextLevel } from "../lib/session/use-accept-next-level";
import { useMissionLinks } from "../lib/session/use-mission-links";
import { useStopTaps } from "../lib/session/use-stop-taps";
import { getSessionHref } from "../lib/session/use-study-navigation";
import { getFocusTestActions } from "../onboarding/focus-test-client-actions";
import {
  changePlanAction,
  chooseExamOptionAction,
  decidePlanChangeAction,
} from "../plan/journey-actions";
import { CompanyLessonsNotice } from "./company-lessons-notice";
import { getPageStepHref } from "./page-step-href";
import { skipPageMissionAction } from "./skip-page-mission-action";
import { type TodayScreenData } from "./today-view";
import { toHostUpload, useUploadAnswer } from "./use-upload-answer";
import { writtenLessonHref } from "./written-lesson-href";

/**
 * An upload ask answered here shows its thanks while the learner stays, whatever Today read since,
 * and one dismissed here stays away.
 */
function toHostNotices({
  data,
  goalId,
  onUploadAnswered,
  onUploadDismissed,
  onUploadUnreadable,
  uploadState,
}: ReturnType<typeof useUploadAnswer> & {
  data: TodayScreenData;
  goalId: string;
}): TodayHostNotices {
  const { language, today } = data;

  const { answered, request: upload } = toHostUpload({
    state: uploadState,
    today: today.uploadRequest,
  });

  return {
    practice: language?.pronunciation ? (
      <PronunciationNotice
        href={`/pronunciation?goal=${goalId}`}
        pronunciation={language.pronunciation}
      />
    ) : null,
    sourceChange: today.sourceChange ? <TodayChangeNotice message={today.sourceChange} /> : null,
    uploadRequest: upload ? (
      <UploadRequestClient
        answered={answered}
        onAnswered={(source) => onUploadAnswered(upload, source)}
        onDismissed={onUploadDismissed}
        onUnreadable={(source) => onUploadUnreadable(upload, source)}
        request={upload}
      />
    ) : null,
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

/** An ask for the next lessons answers without the stage, which is the one already on screen. */
function keepStage({ next, read }: { next: GoalNext; read: GoalNext }): GoalNext {
  return next.status === "preparing" && !next.stage && read.status !== "finished"
    ? { ...next, stage: read.stage }
    : next;
}

/** What a tap's answer brought is drawn at once, until Today reads itself again. */
function useShownNext({ read, refresh }: { read: GoalNext; refresh: () => void }) {
  const [came, setCame] = useState<{ from: GoalNext; next: GoalNext } | null>(null);

  const onNext = (next: GoalNext) => {
    setCame({ from: read, next: keepStage({ next, read }) });
    refresh();
  };

  return { next: came?.from === read ? came.next : read, onNext };
}

function opensUpNext(stop: GoalStop): boolean {
  return Boolean(stop.hold) || (stop.kind === "mock" && stop.status === "todo");
}

/**
 * A written lesson, or one under way, opens its own page at once, which starts it there. One a limit
 * holds opens Up next, which says when more come back.
 */
function toStopOpen({
  start,
  stop,
  today,
}: {
  start: StartStop;
  stop: GoalStop;
  today: GoalTodayView;
}): StopOpen {
  const { goal } = today;

  if (opensUpNext(stop)) {
    return { href: getSessionHref({ goalId: goal.id, limit: null, stopKey: stop.key }) };
  }

  const href = writtenLessonHref({ stop, today });
  return href ? { href, lessonWritten: true } : getStopStarts({ start, stop });
}

/** The page keys it by goal, so a goal switch draws fresh. */
export function TodayClient({
  banner,
  data,
  news,
  readAt,
  unfinishedGoal,
}: {
  banner: React.ReactNode;
  data: TodayScreenData;
  news: React.ReactNode;
  readAt: number;
  unfinishedGoal: React.ReactNode;
}) {
  const router = useRouter();
  const refresh = useCallback(() => router.refresh(), [router]);
  const { next, onNext } = useShownNext({ read: data.today.next, refresh });
  const today = { ...data.today, next };
  const { goal, userId } = today;
  const goalId = goal.id;

  const { company } = useLearnerSite();
  const learner = useFrameLearner();
  const places = learner.status === "ready" ? learner.summary.places : null;
  const taps = useStopTaps({ goalId, learner: userId, onNext });

  const focusTestActions = useFocusTestSuggestionActions(goalId);

  const missionLinks = useMissionLinks({
    goalId,
    openStop: (request) => {
      const { goalId: target, stopKey } = request;
      const stop = getNextStops(next).find((item) => item.key === stopKey);

      if (target !== goalId || (stop && opensUpNext(stop))) {
        router.push(getSessionHref({ goalId: target, limit: null, stopKey }));
        return Promise.resolve(true);
      }

      return taps.startStop({ ...request, fightId: stop ? getFightId(stop) : null });
    },
  });

  const uploadAnswer = useUploadAnswer();
  const acceptNextLevel = useAcceptNextLevel();

  useReportTabMissions({
    day: { goalId, localDate: today.week.today },
    missions: today.missions,
    readAt,
    userId,
  });

  const hear = useHearMissions();
  const refreshOnPlanChange = useRefreshOnPlanChange({ goalId, readAt, watch: "today" });

  return (
    <>
      {today.rebuild === "preparing" && <RebuildFollower goalId={goalId} onSettled={refresh} />}
      <TodayScreen
        actions={{
          ...focusTestActions,
          acceptNextLevel,
          archiveGoal: async () => {
            const here = currentVisit();
            const outcome = await setGoalStatusAction(goalId, "archived");

            if (outcome === "saved" && here()) {
              refresh();
            }

            return outcome === "saved";
          },
          chooseExamOption: (input) => hear(chooseExamOptionAction(goalId, input)),
          collectionHref: getMenu("collection").url,
          courseHref: getCourseHref,
          examHref: "/exam",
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
          lessonAgainHref: (lessonId) => getLessonAgainHref({ lessonId, origin: "/today" }),
          lessonsHref: "/lessons",
          missionLinks,
          mistakesHref: "/mistakes",
          open: (stop) => toStopOpen({ start: taps.start, stop, today }),
          pageMission: {
            hrefOf: getPageStepHref,
            skip: async () => {
              const skipped = await skipPageMissionAction();

              if (skipped) {
                refresh();
              }

              return skipped;
            },
          },
          prepare: taps.prepare,
          readLesson: readLessonReadiness,
          readWeeklyRecap: company
            ? undefined
            : () => readWeeklyRecap({ goalId, weekStart: today.week.today }),
          refresh: refreshOnPlanChange,
          reread: refresh,
          retryRebuild: () => retryGoalRebuildAction(goalId),
          skip: taps.skip,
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
        lessons={data.lessons}
        mockEntry={data.mocks && <MockEntryRow hrefs={MOCK_ENTRY_HREFS} view={data.mocks} />}
        news={news}
        notices={toHostNotices({ ...uploadAnswer, data, goalId })}
        person={learner.status === "ready" ? learner.summary.account : null}
        readAt={readAt}
        speakingEntry={places?.speaking && <SpeakingPracticeRow href="/speaking" />}
        today={today}
        unfinishedGoal={unfinishedGoal}
      />
    </>
  );
}
