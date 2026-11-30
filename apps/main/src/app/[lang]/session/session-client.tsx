"use client";

import { SessionCeremony } from "@/components/learn/session-ceremony";
import { type QuestionTutorViewer, useQuestionTutor } from "@/components/learn/use-question-tutor";
import { useSignUpHref } from "@/components/learn/use-sign-up-href";
import { TaskStudyBlockSkip } from "@/components/session/task-study-block-skip";
import { useRouter } from "@/i18n/navigation";
import { updateFocusTestAction } from "@/lib/focus-test/focus-test-controls";
import { noteAppWrite } from "@/lib/http/app-write-ledger";
import { type LearnerBuddy } from "@/lib/learn/learner-buddy";
import { useLessonPlayerHref } from "@/lib/lessons/use-lesson-player-href";
import { useReminderOfferActions } from "@/lib/reminders/use-reminder-offer-actions";
import { type DayEntry, type TapStep } from "@/lib/session/day-entry";
import {
  endDayEntry,
  failDayEntry,
  markDayEntryApplied,
  moveDayEntry,
} from "@/lib/session/day-entry-registry";
import { readLessonReadiness } from "@/lib/session/read-lesson-readiness";
import { sendStudyAnswer } from "@/lib/session/study-answer-request";
import { toStudyBlockSkip } from "@/lib/session/study-block-skip";
import {
  claimSummaryVisitAction,
  finishStudyBlockAction,
} from "@/lib/session/study-session-actions";
import { answerHere, openingHere, stayingHere } from "@/lib/session/tap-answer";
import { useDayEntry, useDayTap } from "@/lib/session/use-day-entry";
import { useDayTaps } from "@/lib/session/use-day-taps";
import { useSetStudyBlockSkipped } from "@/lib/session/use-study-block-skip";
import {
  getCurrentLocation,
  getSessionHref,
  useGoToStudyDestination,
  useStudyNavigation,
} from "@/lib/session/use-study-navigation";
import { type WarmUpDeck } from "@zoonk/core/library/warm-ups/warm-up-contract";
import { type DayBlockRef } from "@zoonk/core/sessions/day-block";
import { type SessionPageView } from "@zoonk/core/sessions/get-session-page-view";
import { type LessonNotWritten } from "@zoonk/learn/_components/lesson-not-written-notice";
import { type LessonKind } from "@zoonk/learn/generation/generation-kinds";
import { NextStop, type NextStopLesson, type NextStopTap } from "@zoonk/learn/session/next-stop";
import { QuestionBlock } from "@zoonk/learn/session/question-block/question-block";
import {
  type DayStep,
  type StudyBlockDetail,
  type StudyDay,
  type StudySession,
  type StudySessionSummary,
} from "@zoonk/learn/session/session-types";
import { SessionSummary, type SummaryGoalKind } from "@zoonk/learn/session/summary/session-summary";
import { safeAsync } from "@zoonk/utils/error";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useCallback, useEffect, useEffectEvent, useTransition } from "react";
import { SESSION_EXIT_HREF } from "./session-exit";

export function SessionBlockClient({
  detail,
  goal,
  session,
  tutor,
}: {
  detail: StudyBlockDetail;
  goal: SessionPageView["goal"];
  session: StudySession;
  tutor: QuestionTutorViewer;
}) {
  const navigation = useStudyNavigation(session.id);
  const router = useRouter();
  const lessonHref = useLessonPlayerHref();
  const questionTutor = useQuestionTutor(tutor);
  const ids = { blockId: detail.block.id, sessionId: session.id };
  const firstUnanswered = detail.questions.find((question) => question.answered === null)?.itemId;

  useEffect(() => {
    endDayEntry();
  }, []);

  /** The day is read by its goal, not by this block: a block left with no questions is gone from it. */
  const skipTestQuestions = async () => {
    const answered = await answerHere(
      updateFocusTestAction(goal.id, {
        sessionQuestions: "skippedToday",
        timeZone: getLocalTimeZone(),
      }),
      openingHere(),
    );

    if (typeof answered === "string") {
      return answered === "left";
    }

    const saved = answered.answer;
    const href = getSessionHref({ goalId: goal.id, limit: null });

    if (saved && href === getCurrentLocation()) {
      router.refresh();
    } else if (saved) {
      router.replace(href);
    }

    return saved !== null;
  };

  return (
    <TaskStudyBlockSkip
      block={detail.block}
      offer={toStudyBlockSkip(detail.block, { goalId: goal.id, localDate: session.localDate })}
    >
      <QuestionBlock
        actions={{
          answer: (input) => sendStudyAnswer({ ...ids, ...input }),
          continueSession: navigation.continueSession,
          // Expiring the router's pages would draw the screen again over the moment, so it's noted for later.
          finish: () =>
            noteAppWrite(finishStudyBlockAction({ ...ids, timeZone: getLocalTimeZone() })),
          refresh: () => router.refresh(),
          skipTestQuestions: goal.kind === "exam" ? skipTestQuestions : undefined,
          stop: navigation.stop,
        }}
        blocks={session.blocks}
        buddy={tutor.buddy}
        renderCeremony={(moments, onClose) => (
          <SessionCeremony buddy={tutor.buddy} moments={moments} onClose={onClose} />
        )}
        detail={detail}
        exitHref={SESSION_EXIT_HREF}
        key={`${detail.block.id}:${firstUnanswered ?? "answered"}`}
        lessonHref={lessonHref}
        tutor={questionTutor}
      />
    </TaskStudyBlockSkip>
  );
}

/** The tap's entry keeps the step busy until what it opened shows, so the step never goes idle first. */
function useApplyTap({ entry, tap }: { entry: DayEntry | null; tap: NextStopTap | null }): boolean {
  const router = useRouter();
  const go = useGoToStudyDestination();
  const [applying, startApplying] = useTransition();
  const result = tap ? entry?.result : null;

  const apply = useEffectEvent(() => {
    if (!entry || entry.applied || !result || result.kind === "failed") {
      return;
    }

    startApplying(async () => {
      markDayEntryApplied(entry.id);

      if (result.kind === "refresh") {
        router.refresh();
        return;
      }

      const { data: went } = await safeAsync(() =>
        go(result.destination, {
          here: entry.here,
          onSessionAddress: (address) => moveDayEntry(entry.id, address),
        }),
      );

      if (!went) {
        failDayEntry(entry.id);
      }
    });
  });

  useEffect(() => {
    if (result) {
      apply();
    }
  }, [result]);

  useEffect(() => {
    if (!applying && entry?.applied) {
      endDayEntry(entry.id);
    }
  }, [applying, entry]);

  return applying;
}

export function SessionNextStopClient({
  alternative,
  day,
  generationId,
  goalId,
  lesson,
  lessonKind,
  notWritten,
  step,
  stepRef,
  userId,
  warmUp,
}: {
  alternative: DayStep | null;
  day: StudyDay;
  generationId: string | null;
  goalId: string;
  lesson: NextStopLesson;
  lessonKind: LessonKind;
  notWritten: LessonNotWritten | null;
  step: DayStep;
  stepRef: DayBlockRef | null;
  userId: string;
  warmUp: WarmUpDeck | null;
}) {
  const router = useRouter();
  const skip = useSetStudyBlockSkipped("nextStop");
  const sessionId = day.status === "unstarted" ? null : day.id;
  const navigation = useStudyNavigation(sessionId ?? "");
  const refresh = useCallback(() => router.refresh(), [router]);
  const taps = useDayTaps({ day: { sessionId, shown: { day, goalId, userId } }, refresh });
  const entry = useDayEntry();
  const tapped = useDayTap({ blocks: day.blocks, goalId, localDate: day.localDate });
  const applying = useApplyTap({ entry, tap: tapped?.tap ?? null });

  const tap =
    tapped?.tap ??
    (applying && entry
      ? { focus: entry.focusMain, state: "opening" as const, tappedAt: entry.tappedAt }
      : null);

  const own = !tapped || tapped.step.position === step.position;
  const drawn = tapped ? tapped.step : step;
  const drawnRef = own ? stepRef : (entry?.step.ref ?? null);

  const toTapStep = (target: DayStep): TapStep => ({
    blockId: "id" in target ? target.id : null,
    position: target.position,
    ref: target.position === drawn.position ? drawnRef : null,
    screen: "session",
  });

  const start = (target: DayStep) =>
    target.position === step.position && sessionId === null
      ? taps.next(toTapStep(target))
      : taps.open(toTapStep(target));

  return (
    <NextStop
      goalId={goalId}
      actions={{
        readLesson: readLessonReadiness,
        refresh,
        skip: (block) => skip(toStudyBlockSkip(block, { goalId, localDate: day.localDate })),
        start,
        stop: navigation.stop,
      }}
      alternative={tapped ? null : alternative}
      block={drawn}
      blocks={day.blocks}
      exitHref={SESSION_EXIT_HREF}
      generationId={tapped ? null : generationId}
      lesson={tapped ? "ready" : lesson}
      lessonKind={lessonKind}
      lessonsComing={day.lessonsComing}
      minutesLeft={day.minutes.left}
      notWritten={tapped ? null : notWritten}
      sessionBar={day.sessionBar}
      tap={tap}
      warmUp={tapped ? null : warmUp}
    />
  );
}

export function SessionSummaryClient({
  goalKind,
  isGuest,
  buddy,
  requested,
  sessionId,
  stopped,
  summary,
}: {
  goalKind: SummaryGoalKind;
  isGuest: boolean;
  buddy: LearnerBuddy;
  requested: boolean;
  sessionId: string;
  stopped: boolean;
  summary: StudySessionSummary;
}) {
  const navigation = useStudyNavigation(sessionId);
  const router = useRouter();
  const signUpHref = useSignUpHref();
  const reminderActions = useReminderOfferActions();

  return (
    <SessionSummary
      key={router.bfcacheId}
      actions={{
        addExtraTime: navigation.addExtraTime,
        keepGoing: navigation.continueSession,
        refresh: () => router.refresh(),
        visit: async (visitId) => {
          const result = await answerHere(
            claimSummaryVisitAction(sessionId, visitId),
            stayingHere(),
          );

          if (result === "left") {
            return "left";
          }

          if (result === "failed" || result.answer === null) {
            return null;
          }

          if (result.answer === "unavailable" || (!result.answer && !requested)) {
            router.replace(SESSION_EXIT_HREF);
            return "left";
          }

          return result.answer;
        },
      }}
      buddy={buddy}
      exitHref={SESSION_EXIT_HREF}
      goalKind={goalKind}
      mistakesHref="/mistakes"
      reminderActions={reminderActions}
      renderCeremony={(moments, onClose) => (
        <SessionCeremony buddy={buddy} moments={moments} onClose={onClose} />
      )}
      signUpHref={isGuest ? signUpHref : null}
      stopped={stopped}
      summary={summary}
    />
  );
}
