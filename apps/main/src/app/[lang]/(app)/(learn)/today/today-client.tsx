"use client";

import {
  retryGoalRebuildAction,
  setGoalStatusAction,
} from "@/app/[lang]/(app)/(learn)/_components/goal-status-action";
import {
  changePlanAction,
  chooseExamOptionAction,
  decidePlanChangeAction,
} from "@/app/[lang]/(app)/(learn)/plan/journey-actions";
import { getFocusTestActions } from "@/app/[lang]/(app)/(onboarding)/start/focus-test-client-actions";
import { UploadRequestClient } from "@/components/learn/upload-request-client";
import { getCourseHref } from "@/data/courses/course-href";
import { useRouter } from "@/i18n/navigation";
import { updateFocusTestAction } from "@/lib/focus-test/focus-test-controls";
import { RebuildFollower } from "@/lib/goals/rebuild-follower";
import { useAnswerSuggestedGoal } from "@/lib/goals/use-answer-suggested-goal";
import { useFollowTimeZone } from "@/lib/goals/use-follow-time-zone";
import { useReportTabMissions } from "@/lib/learn/tab-missions-provider";
import { useRefreshOnPlanChange } from "@/lib/learn/use-refresh-on-plan-change";
import { getMenu } from "@/lib/menu";
import { MOCK_ENTRY_HREFS } from "@/lib/mocks/mock-entry-hrefs";
import { getStopLessonHref } from "@/lib/session/lesson-opening";
import { readLessonReadiness } from "@/lib/session/read-lesson-readiness";
import { answerMemoryInsightAction } from "@/lib/session/study-session-actions";
import { answerHere, openingHere } from "@/lib/session/tap-answer";
import { useAcceptNextLevel } from "@/lib/session/use-accept-next-level";
import { useMissionLinks } from "@/lib/session/use-mission-links";
import { useStopTaps } from "@/lib/session/use-stop-taps";
import { getSessionHref } from "@/lib/session/use-study-navigation";
import { type SuggestedGoalView } from "@zoonk/core/goals/suggestions/suggested-goal-contract";
import { type GoalNext, type GoalStop } from "@zoonk/core/sets/set-contract";
import { type GoalTodayView } from "@zoonk/core/view-models/today/get-today";
import { type StopOpen } from "@zoonk/learn/_components/stop-row";
import { SpeakingPracticeRow } from "@zoonk/learn/language/exam-speaking/speaking-practice-screen";
import { PronunciationNotice } from "@zoonk/learn/language/today/language-today-section";
import { MockEntryRow } from "@zoonk/learn/mock/mock-entry";
import { getLessonHold } from "@zoonk/learn/today/today-cap";
import { TodayChangeNotice } from "@zoonk/learn/today/today-change-notice";
import { type TodayHostNotices, TodayScreen } from "@zoonk/learn/today/today-screen";
import { SuggestedGoalOffer } from "@zoonk/learn/today/today-suggested-goal";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useCallback, useEffect, useState } from "react";
import { type TodayScreenData } from "./today-view";
import { toHostUpload, useUploadAnswer } from "./use-upload-answer";

/** Again each time the router drops the prefetch; it fetches nothing for a copy it still holds fresh. */
function usePrefetchSessionFrame(href: string) {
  const router = useRouter();

  useEffect(() => {
    let active = true;

    const prefetch = () => {
      if (active) {
        router.prefetch(href, { onInvalidate: prefetch });
      }
    };

    prefetch();

    return () => {
      active = false;
    };
  }, [href, router]);
}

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
      const saved = await updateFocusTestAction(goalId, {
        suggestion: "dismissed",
        timeZone: getLocalTimeZone(),
      });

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

      router.push("/focus-test");
      return true;
    },
  };
}

/** What a tap's answer brought is drawn at once, until Today reads itself again. */
function useShownNext({ read, refresh }: { read: GoalNext; refresh: () => void }) {
  const [came, setCame] = useState<{ from: GoalNext; next: GoalNext } | null>(null);

  const onNext = useCallback(
    (next: GoalNext) => {
      setCame({ from: read, next });
      refresh();
    },
    [read, refresh],
  );

  return { next: came?.from === read ? came.next : read, onNext };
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
  start: (stop: GoalStop) => Promise<boolean>;
  stop: GoalStop;
  today: GoalTodayView;
}): StopOpen {
  const { goal, next } = today;
  const { lessonId } = stop;
  const setId = next.status === "set" ? next.set.id : null;

  if (getLessonHold({ allowance: today.allowance, stop })) {
    return { href: getSessionHref({ goalId: goal.id, limit: null, stopKey: stop.key }) };
  }

  return stop.kind === "lesson" && lessonId && today.lessonStatus[lessonId] === "ready"
    ? {
        href: getStopLessonHref({ goalId: goal.id, setId, stop: { ...stop, lessonId } }),
        lessonWritten: true,
      }
    : { start: () => start(stop) };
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

  const taps = useStopTaps({
    goalId,
    learner: userId,
    onNext,
    setId: next.status === "set" ? next.set.id : null,
  });

  const focusTestActions = useFocusTestSuggestionActions(goalId);
  const missionLinks = useMissionLinks({ goalId, openStop: taps.startStop });
  const uploadAnswer = useUploadAnswer();
  const answerSuggestedGoal = useAnswerSuggestedGoal({ hasGoal: true });
  const acceptNextLevel = useAcceptNextLevel();

  useFollowTimeZone(goalId);

  useReportTabMissions({
    day: { goalId, localDate: today.week.today },
    missions: today.missions,
    readAt,
    userId,
  });

  const refreshOnPlanChange = useRefreshOnPlanChange({ goalId, readAt, watch: "today" });

  usePrefetchSessionFrame(getSessionHref({ goalId, limit: null }));

  return (
    <>
      {today.rebuild === "preparing" && <RebuildFollower goalId={goalId} onSettled={refresh} />}
      <TodayScreen
        actions={{
          ...focusTestActions,
          acceptNextLevel,
          answerInsight: answerMemoryInsightAction,
          answerSuggestedGoal,
          archiveGoal: async () => {
            const outcome = await setGoalStatusAction(goalId, "archived");

            if (outcome === "saved") {
              refresh();
            }

            return outcome === "saved";
          },
          chooseExamOption: (input) => chooseExamOptionAction(goalId, input),
          completedLessonsHref: "/completed-lessons",
          courseHref: getCourseHref,
          examHref: "/exam",
          keepStudying: async () => {
            const reply = await changePlanAction(goalId, [
              { fullCourse: true, kind: "setFullCourse" },
            ]);

            if (reply?.status === "applied") {
              refresh();
            }

            return reply?.status === "applied";
          },
          missionLinks,
          mistakesHref: "/mistakes",
          open: (stop) => toStopOpen({ start: taps.start, stop, today }),
          prepare: taps.prepare,
          readLesson: readLessonReadiness,
          refresh: refreshOnPlanChange,
          reread: refresh,
          retryRebuild: () => retryGoalRebuildAction(goalId),
          savedLessonsHref: "/saved-lessons",
          skip: taps.skip,
          undoExamChoice: (changeId) =>
            decidePlanChangeAction(goalId, { changeId, status: "undone" }),
          weekSummaryHref: getMenu("logbook").url,
        }}
        banner={banner}
        buddy={data.buddy}
        completedLessons={data.completedLessons}
        examOver={data.examOver}
        mistakes={data.mistakes}
        mockEntry={data.mocks && <MockEntryRow hrefs={MOCK_ENTRY_HREFS} view={data.mocks} />}
        notices={toHostNotices({ ...uploadAnswer, data, goalId })}
        readAt={readAt}
        savedLessons={data.savedLessons}
        speakingEntry={data.language?.speaking && <SpeakingPracticeRow href="/speaking" />}
        today={today}
        unfinishedGoal={unfinishedGoal}
      />
    </>
  );
}

export function SuggestedGoalClient({ suggestion }: { suggestion: SuggestedGoalView }) {
  const answer = useAnswerSuggestedGoal({ hasGoal: false });

  return (
    <SuggestedGoalOffer
      onAnswer={(status) => answer({ status, suggestion })}
      suggestion={suggestion}
    />
  );
}
