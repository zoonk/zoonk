"use client";

import { setGoalStatusAction } from "@/app/[lang]/(app)/(learn)/_components/goal-status-action";
import {
  changePlanAction,
  chooseExamOptionAction,
} from "@/app/[lang]/(app)/(learn)/plan/journey-actions";
import { getFocusTestActions } from "@/app/[lang]/(app)/(onboarding)/start/focus-test-client-actions";
import { UploadRequestClient } from "@/components/learn/upload-request-client";
import { useRouter } from "@/i18n/navigation";
import { updateFocusTestAction } from "@/lib/focus-test/focus-test-controls";
import { useAnswerSuggestedGoal } from "@/lib/goals/use-answer-suggested-goal";
import { useFollowTimeZone } from "@/lib/goals/use-follow-time-zone";
import { toStudyDayDate } from "@/lib/learn/tab-missions";
import { useReportTabMissions } from "@/lib/learn/tab-missions-provider";
import { useRefreshOnPlanChange } from "@/lib/learn/use-refresh-on-plan-change";
import { MOCK_ENTRY_HREFS } from "@/lib/mocks/mock-entry-hrefs";
import { getLessonAgainHref } from "@/lib/public/public-hrefs";
import { type TapStep } from "@/lib/session/day-entry";
import { getStudyLessonHref } from "@/lib/session/lesson-opening";
import { readLessonReadiness } from "@/lib/session/read-lesson-readiness";
import { toStudyBlockSkip } from "@/lib/session/study-block-skip";
import { answerMemoryInsightAction } from "@/lib/session/study-session-actions";
import { answerHere, openingHere } from "@/lib/session/tap-answer";
import { useDayTaps } from "@/lib/session/use-day-taps";
import { useMissionLinks } from "@/lib/session/use-mission-links";
import { useSetStudyBlockSkipped } from "@/lib/session/use-study-block-skip";
import { getSessionHref } from "@/lib/session/use-study-navigation";
import { useStartTestOut } from "@/lib/test-out/use-start-test-out";
import { type SuggestedGoalView } from "@zoonk/core/goals/suggestions/suggested-goal-contract";
import { type DayBlockRef, findNextCall } from "@zoonk/core/sessions/day-block";
import { SpeakingPracticeRow } from "@zoonk/learn/language/exam-speaking/speaking-practice-screen";
import { PronunciationNotice } from "@zoonk/learn/language/today/language-today-section";
import { MockEntryRow } from "@zoonk/learn/mock/mock-entry";
import { type DayStep } from "@zoonk/learn/session/session-types";
import { TodayChangeNotice } from "@zoonk/learn/today/today-change-notice";
import { type TodayHostNotices, TodayScreen } from "@zoonk/learn/today/today-screen";
import { SuggestedGoalOffer } from "@zoonk/learn/today/today-suggested-goal";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useCallback, useEffect, useMemo } from "react";
import { type TodayScreenData } from "./today-view";
import { useDecidePlanChange } from "./use-decide-plan-change";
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

function toTapSteps(data: TodayScreenData): TapStep[] {
  return data.today.session.blocks.flatMap((block, index) => {
    const step = data.steps[index];

    return step
      ? [{ ...step, blockId: "id" in block ? block.id : null, position: block.position }]
      : [];
  });
}

/** The next lesson to open, or else the call the day waits on. */
function getContinueHref(today: TodayScreenData["today"]): string | null {
  const next = today.session.blocks.find((block) => block.position === today.session.nextPosition);
  const call = findNextCall({ goalKind: today.goal.kind, session: today.session });

  return (
    (next && getStudyLessonHref({ block: next, goalId: today.goal.id, session: today.session })) ||
    (call ? `/checkpoint/${call.blockId}?session=${call.sessionId}` : null)
  );
}

/** A day end this browser's clock already passed is left to the server's next read, so a clock ahead of the server never reads again in a loop. */
function useReadAgainAtDayEnd(dayEndsAt: number) {
  const router = useRouter();

  useEffect(() => {
    const wait = dayEndsAt - Date.now();

    if (wait <= 0) {
      return;
    }

    const timer = setTimeout(() => router.refresh(), wait);
    return () => clearTimeout(timer);
  }, [dayEndsAt, router]);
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

/** The page keys it by goal and day, so a new day (midnight, a goal switch) draws fresh. */
export function TodayClient({
  banner,
  data,
  readAt,
  unfinishedGoal,
  userId,
}: {
  banner: React.ReactNode;
  data: TodayScreenData;
  readAt: number;
  unfinishedGoal: React.ReactNode;
  userId: string;
}) {
  const router = useRouter();
  const { today } = data;
  const goalId = today.session.goalId ?? today.goal.id;
  const refresh = useCallback(() => router.refresh(), [router]);
  const steps = useMemo(() => toTapSteps(data), [data]);
  const focusTestActions = useFocusTestSuggestionActions(today.goal.id);

  const taps = useDayTaps({
    day: {
      sessionId: today.session.status === "unstarted" ? null : today.session.id,
      shown: { day: today.session, goalId, userId },
    },
    refresh,
  });

  const stepAt = (position: number | null) => steps.find((step) => step.position === position);

  const openStep = useCallback(
    (ref: DayBlockRef) => {
      const step = steps.find((candidate) => candidate.position === ref.position);
      return step ? taps.open(step) : Promise.resolve(false);
    },
    [steps, taps],
  );

  const showIntro = useCallback(
    (blockId: string) => {
      const step = steps.find((candidate) => candidate.blockId === blockId);
      return step ? taps.showIntro({ next: false, step }) : false;
    },
    [steps, taps],
  );

  const missionLinks = useMissionLinks(today.goal.id, {
    learner: userId,
    openStep,
    refresh,
    showIntro,
  });

  const uploadAnswer = useUploadAnswer();
  const answerSuggestedGoal = useAnswerSuggestedGoal({ hasGoal: true });
  const startTestOut = useStartTestOut();
  const sessionHref = getSessionHref({ goalId, limit: null });

  const setSkipped = useSetStudyBlockSkipped("today");

  useFollowTimeZone(goalId);
  useReadAgainAtDayEnd(today.session.dayEndsAt);

  const decidePlanChange = useDecidePlanChange(today);

  useReportTabMissions({
    day: { goalId, localDate: toStudyDayDate(today.session.localDate) },
    missions: today.session.missions,
    readAt,
    userId,
  });

  const refreshOnPlanChange = useRefreshOnPlanChange({
    goalId: today.goal.id,
    readAt,
    watch: "today",
  });

  usePrefetchSessionFrame(sessionHref);

  return (
    <TodayScreen
      banner={banner}
      language={data.language ?? null}
      readAt={readAt}
      actions={{
        ...focusTestActions,
        addExtraTime: taps.addExtraTime,
        adjustTimeHref: "/plan?focus=time",
        answerInsight: answerMemoryInsightAction,
        answerSuggestedGoal,
        archiveGoal: async () => {
          const outcome = await setGoalStatusAction(today.goal.id, "archived");

          if (outcome === "saved") {
            refresh();
          }

          return outcome === "saved";
        },
        buddyHref: "/buddy",
        catchUp: taps.catchUp,
        challengeHref: (planItemId) => `/challenge/${planItemId}`,
        changePlan: async (operations) => {
          const outcome = await changePlanAction(today.goal.id, operations);
          return outcome?.status === "applied" ? outcome.change : null;
        },
        chooseExamOption: async (input) => {
          const outcome = await chooseExamOptionAction(today.goal.id, input);
          return outcome?.change ?? null;
        },
        chooseFocusHref: "/plan?focus=choose",
        completedLessonsHref: "/completed-lessons",
        continueHref: getContinueHref(today),
        continueSession: () => {
          const next = stepAt(today.session.nextPosition);
          return next ? taps.next(next) : Promise.resolve(false);
        },
        decidePlanChange,
        examHref: "/exam",
        lessonAgainHref: (lessonId) => getLessonAgainHref({ lessonId, origin: "/today" }),
        lessonHref: (block) =>
          getStudyLessonHref({ block, goalId: today.goal.id, session: today.session }),
        missionLinks,
        mistakesHref: "/mistakes",
        openBlock: (block: DayStep) => {
          const step = stepAt(block.position);
          return step ? taps.open(step) : Promise.resolve(false);
        },
        plusHref: "/subscription",
        prepareLessons: taps.prepareLessons,
        readLesson: readLessonReadiness,
        refresh: refreshOnPlanChange,
        reread: refresh,
        savedLessonsHref: "/saved-lessons",
        setBlockSkipped: (block) =>
          setSkipped(toStudyBlockSkip(block, { goalId, localDate: today.session.localDate })),
        startTestOut: (chapterId) =>
          startTestOut({ chapterId, fromSession: true, goalId: today.goal.id }),
        studyEverythingHref: "/plan?focus=everything",
        summaryHref: getSessionHref({ goalId, limit: null, summary: true }),
      }}
      buddy={data.buddy}
      completedLessons={data.completedLessons}
      missions={{ fullMeal: today.session.fullMeal, missions: today.session.missions }}
      mistakes={data.mistakes}
      mockEntry={data.mocks && <MockEntryRow hrefs={MOCK_ENTRY_HREFS} view={data.mocks} />}
      notices={toHostNotices({ ...uploadAnswer, data, goalId: today.goal.id })}
      planEnd={data.planEnd}
      savedLessons={data.savedLessons}
      speakingEntry={
        data.language?.speaking && (
          <SpeakingPracticeRow entry={data.language.speaking} href="/speaking" />
        )
      }
      today={today}
      unfinishedGoal={unfinishedGoal}
    />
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
