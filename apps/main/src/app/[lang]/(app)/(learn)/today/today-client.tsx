"use client";
import { getFocusTestActions } from "@/app/[lang]/(app)/(onboarding)/start/focus-test-client-actions";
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
import { UploadRequestClient } from "@zoonk/learner-web/components/learn/upload-request-client";
import { useFrameLearner } from "@zoonk/learner-web/components/learner/learner-seed-provider";
import { getCourseHref } from "@zoonk/learner-web/data/courses/course-href";
import {
  retryGoalRebuildAction,
  setGoalStatusAction,
} from "@zoonk/learner-web/frame/goal-status-action";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { updateFocusTestAction } from "@zoonk/learner-web/lib/focus-test/focus-test-controls";
import { getPlanFocusTestHref } from "@zoonk/learner-web/lib/focus-test/focus-test-href";
import { RebuildFollower } from "@zoonk/learner-web/lib/goals/rebuild-follower";
import { useReportTabMissions } from "@zoonk/learner-web/lib/learn/tab-missions-provider";
import { useRefreshOnPlanChange } from "@zoonk/learner-web/lib/learn/use-refresh-on-plan-change";
import { getLessonAgainHref } from "@zoonk/learner-web/lib/lessons/lesson-origin";
import { getMenu } from "@zoonk/learner-web/lib/menu";
import { MOCK_ENTRY_HREFS } from "@zoonk/learner-web/lib/mocks/mock-entry-hrefs";
import { getTodayQuestionHref } from "@zoonk/learner-web/lib/profile/today-question";
import { readLessonReadiness } from "@zoonk/learner-web/lib/session/read-lesson-readiness";
import { answerMemoryInsightAction } from "@zoonk/learner-web/lib/session/study-session-actions";
import { answerHere, openingHere } from "@zoonk/learner-web/lib/session/tap-answer";
import { useAcceptNextLevel } from "@zoonk/learner-web/lib/session/use-accept-next-level";
import { useMissionLinks } from "@zoonk/learner-web/lib/session/use-mission-links";
import { useStopTaps } from "@zoonk/learner-web/lib/session/use-stop-taps";
import { getSessionHref } from "@zoonk/learner-web/lib/session/use-study-navigation";
import {
  changePlanAction,
  chooseExamOptionAction,
  decidePlanChangeAction,
} from "@zoonk/learner-web/plan/journey-actions";
import { currentVisit } from "@zoonk/utils/page-visit";
import { useCallback, useState } from "react";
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

  const onNext = useCallback(
    (next: GoalNext) => {
      setCame({ from: read, next: keepStage({ next, read }) });
      refresh();
    },
    [read, refresh],
  );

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
  readAt,
  unfinishedGoal,
}: {
  banner: React.ReactNode;
  data: TodayScreenData;
  readAt: number;
  unfinishedGoal: React.ReactNode;
}) {
  const router = useRouter();
  const refresh = useCallback(() => router.refresh(), [router]);
  const { next, onNext } = useShownNext({ read: data.today.next, refresh });
  const today = { ...data.today, next };
  const { goal, userId } = today;
  const goalId = goal.id;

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
          answerInsight: answerMemoryInsightAction,
          archiveGoal: async () => {
            const here = currentVisit();
            const outcome = await setGoalStatusAction(goalId, "archived");

            if (outcome === "saved" && here()) {
              refresh();
            }

            return outcome === "saved";
          },
          chooseExamOption: (input) => hear(chooseExamOptionAction(goalId, input)),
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
          prepare: taps.prepare,
          profileQuestionHref: getTodayQuestionHref,
          readLesson: readLessonReadiness,
          refresh: refreshOnPlanChange,
          reread: refresh,
          retryRebuild: () => retryGoalRebuildAction(goalId),
          skip: taps.skip,
          undoExamChoice: (changeId) =>
            decidePlanChangeAction(goalId, { changeId, status: "undone" }),
          weekSummaryHref: getMenu("logbook").url,
        }}
        banner={banner}
        buddy={data.buddy}
        examOver={data.examOver}
        lessons={data.lessons}
        mockEntry={data.mocks && <MockEntryRow hrefs={MOCK_ENTRY_HREFS} view={data.mocks} />}
        notices={toHostNotices({ ...uploadAnswer, data, goalId })}
        readAt={readAt}
        speakingEntry={places?.speaking && <SpeakingPracticeRow href="/speaking" />}
        today={today}
        unfinishedGoal={unfinishedGoal}
      />
    </>
  );
}
