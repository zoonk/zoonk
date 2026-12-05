"use client";

import { useSignUpHref } from "@/components/learn/use-sign-up-href";
import { useRouter } from "@/i18n/navigation";
import { useReminderOfferActions } from "@/lib/reminders/use-reminder-offer-actions";
import { claimSummaryVisitAction } from "@/lib/session/study-session-actions";
import { answerHere, stayingHere } from "@/lib/session/tap-answer";
import { useStudyNavigation } from "@/lib/session/use-study-navigation";
import { type StudyReminderView } from "@zoonk/core/reminders/study-reminder-contract";
import { type StudySession, type StudySessionSummary } from "@zoonk/learn/session/session-types";
import { SessionSummary, type SummaryGoalKind } from "@zoonk/learn/session/summary/session-summary";
import { SESSION_EXIT_HREF } from "./session-exit";

export function SessionSummaryClient({
  day,
  goalKind,
  isGuest,
  localDate,
  reminder,
  requested,
  sessionId,
  stopped,
  summary,
}: {
  day: Pick<StudySession, "blocks" | "minutes" | "nextBlockId">;
  goalKind: SummaryGoalKind;
  isGuest: boolean;
  localDate: Date;
  reminder: StudyReminderView | null;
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
        keepGoing: navigation.continueSession,
        refresh: () => router.refresh(),
        visit: async (visitId) => {
          const result = await answerHere(
            claimSummaryVisitAction(sessionId, visitId, stopped ? "stopped" : "finished"),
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
      day={{
        blocks: day.blocks,
        minutesLeft: day.minutes.left,
        nextPosition: day.blocks.find((block) => block.id === day.nextBlockId)?.position ?? null,
      }}
      exitHref={SESSION_EXIT_HREF}
      goalKind={goalKind}
      localDate={localDate}
      mistakesHref="/mistakes"
      reminder={reminder}
      reminderActions={reminderActions}
      signUpHref={isGuest ? signUpHref : null}
      stopped={stopped}
      summary={summary}
    />
  );
}
