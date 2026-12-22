"use client";

import { trackEvent } from "@zoonk/core/analytics/client";
import { type CompletionStory } from "@zoonk/core/sessions/completion-story-contract";
import { type GoalNext, type GoalStop, type StopKind } from "@zoonk/core/stops/goal-next-contract";
import { type StudyBlockKind } from "@zoonk/db/enums";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { type OpenStop } from "@zoonk/learn/onboarding/onboarding-actions";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useExtracted } from "next-intl";
import { useCallback, useMemo } from "react";
import { useLearnerSite } from "../../components/learn/learner-site";
import { useRouter } from "../../i18n/navigation";
import { addBackToPlanAction } from "../../plan/journey-actions";
import { noteAppWrite } from "../http/app-write-ledger";
import { MOCK_ENTRY_HREFS } from "../mocks/mock-entry-hrefs";
import { type StopWait } from "./session-stop-param";
import {
  type StopStartOutcome,
  type StopWritingKind,
  prepareGoalNextAction,
  skipStopAction,
  startStopAction,
} from "./stop-actions";
import { answerHere, openingHere, stayingHere } from "./tap-answer";
import { SESSION_PATH, useGoToStudyDestination, useOpenSession } from "./use-study-navigation";
import { useTellStory } from "./use-tell-story";

/** `fightId` is the plan item of a stop that is the Trickster's fight. */
type TappedStop = { fightId?: string | null; goalId: string; stopKey: string };

const STOP_WAITS: Readonly<Partial<Record<StopWritingKind, StopWait>>> = {
  essay: "essay",
  mock: "mockPaper",
  questions: "questions",
};

/**
 * Starts a stop and opens the screen that plays it. One that isn't written yet waits on the
 * session's screen, which follows its run, and one a limit holds says so there. `onNext` draws what
 * came back when the stop the learner saw is gone. Resolves to false only for a failure to show.
 */
export function useStartStop({
  learner,
  onNext,
  onWriting,
}: {
  /** The learner the page was drawn for, so a tap made for someone who left does nothing. */
  learner?: string;
  onNext: (next: GoalNext) => void;
  /** The stop waits for a new writing run, which may keep the run id the screen already follows. */
  onWriting?: (stopKey: string) => void;
}) {
  const router = useRouter();
  const go = useGoToStudyDestination();
  const openSession = useOpenSession();
  const { upgradeHref } = useLearnerSite();

  const apply = useCallback(
    (outcome: StopStartOutcome, tapped: TappedStop, here: () => Promise<boolean>) => {
      const { fightId, goalId, stopKey } = tapped;

      switch (outcome.status) {
        case "started":
          return go(outcome.opening, { here });
        case "changed":
          onNext(outcome.next);
          return true;
        case "writing":
          // His intro waits for his questions itself and opens the fight on its one Start.
          if (fightId && outcome.kind === "questions") {
            router.push(`/challenge/${fightId}`);
            return true;
          }

          onWriting?.(stopKey);

          openSession({
            generationId: outcome.generationId ?? undefined,
            goalId,
            limit: null,
            stopKey,
            wait: STOP_WAITS[outcome.kind],
          });

          return true;
        case "refused":
          openSession({ goalId, limit: outcome.limit, stopKey });
          return true;
        case "setAside":
          openSession({ goalId, limit: null, reason: outcome.status, stopKey });
          return true;
        case "plusRequired":
          if (upgradeHref) {
            router.push(upgradeHref);
          }

          return Boolean(upgradeHref);
        case "needsChoice":
          router.push(MOCK_ENTRY_HREFS.choose);
          return true;
        case "failed":
        case "questionsNeeded":
          return false;
        default:
          return outcome satisfies never;
      }
    },
    [go, onNext, onWriting, openSession, router, upgradeHref],
  );

  return useCallback(
    async (tapped: TappedStop, { afterWriting }: { afterWriting?: boolean } = {}) => {
      const here = openingHere(learner);
      const { goalId, stopKey } = tapped;

      const send = (afterRun?: boolean) =>
        answerHere(
          noteAppWrite(
            startStopAction({
              afterWriting: afterRun,
              goalId,
              stopKey,
              timeZone: getLocalTimeZone(),
            }),
          ),
          here,
        );

      const first = await send(afterWriting);

      // A run that wrote too little leaves nothing to start with, so the same press asks for another.
      const answered =
        afterWriting && typeof first !== "string" && first.answer.status === "questionsNeeded"
          ? await send()
          : first;

      return typeof answered === "string"
        ? answered === "left"
        : apply(answered.answer, tapped, here);
    },
    [apply, learner],
  );
}

const BLOCK_KINDS: Readonly<Record<StopKind, StudyBlockKind>> = {
  call: "checkpoint",
  essay: "produce",
  lesson: "learn",
  mistakes: "practice",
  mock: "checkpoint",
  practice: "practice",
  review: "review",
  test: "practice",
  trickster: "checkpoint",
};

/** A block whose every stop was skipped, such as a long task passed over, earned nothing to tell. */
function earnedSomething({ beats }: CompletionStory): boolean {
  return beats.some(
    (beat) => beat.kind !== "block" || beat.stops.some(({ status }) => status !== "skipped"),
  );
}

/** A skipped lesson leaves the path for the Plan's "Skipped", so one tap brings a slip back. */
function useOfferUndo() {
  const t = useExtracted();
  const saveFailed = useChangeSaveFailed();

  return useCallback(
    ({ goalId, stop }: { goalId: string; stop: Pick<GoalStop, "key" | "kind"> }) => {
      if (stop.kind !== "lesson") {
        return;
      }

      showSuccessToast(
        t({
          description: "A short notice after the learner skipped a lesson, beside an Undo button.",
          message: "Lesson skipped",
        }),
        {
          label: t("Undo"),
          onClick: () => {
            void addBackToPlanAction(goalId, stop.key).then((added) => added ?? saveFailed());
          },
        },
      );
    },
    [saveFailed, t],
  );
}

/**
 * Skips a stop. One that ended a block the learner studied tells that block's story; otherwise `onNext` draws what's next.
 * Resolves to false only for a failure to show.
 */
export function useSkipStop({
  onNext,
  surface,
}: {
  onNext: (next: GoalNext) => void;
  surface: "nextStop" | "task" | "today";
}) {
  const tellStory = useTellStory();
  const offerUndo = useOfferUndo();

  return useCallback(
    async ({
      goalId,
      stop,
    }: {
      goalId: string;
      stop: Pick<GoalStop, "key" | "kind">;
    }): Promise<boolean> => {
      const answered = await answerHere(
        noteAppWrite(skipStopAction({ goalId, stopKey: stop.key, timeZone: getLocalTimeZone() })),
        stayingHere(),
      );

      if (typeof answered === "string") {
        return answered === "left";
      }

      const { answer } = answered;

      if (!answer) {
        return false;
      }

      if (answer.status === "skipped") {
        trackEvent({
          name: "Study Block Skipped",
          properties: { block_kind: BLOCK_KINDS[stop.kind], surface },
        });

        offerUndo({ goalId, stop });
      }

      if (answer.status === "skipped" && answer.story && earnedSomething(answer.story)) {
        return tellStory({ goalId, goalNext: answer.next, story: answer.story });
      }

      onNext(answer.next);
      return true;
    },
    [offerUndo, onNext, surface, tellStory],
  );
}

/**
 * Starts the first stop a plan's reveal offers. A stop already gone sends the learner to what's
 * next on the session's screen.
 */
export function useOpenStop(learner?: string): OpenStop {
  const router = useRouter();
  const startStop = useStartStop({ learner, onNext: () => router.push(SESSION_PATH) });
  return useCallback((tapped) => startStop(tapped), [startStop]);
}

/** Every tap a goal's stops take on Today: start a stop, skip one, or ask for what's next. */
export function useStopTaps({
  goalId,
  learner,
  onNext,
}: {
  goalId: string;
  learner: string;
  onNext: (next: GoalNext) => void;
}) {
  const startStop = useStartStop({ learner, onNext });
  const skipStop = useSkipStop({ onNext, surface: "today" });

  return useMemo(
    () => ({
      prepare: async (): Promise<boolean> => {
        const prepared = await answerHere(
          noteAppWrite(prepareGoalNextAction({ goalId, timeZone: getLocalTimeZone() })),
          stayingHere(learner),
        );

        if (typeof prepared === "string") {
          return prepared === "left";
        }

        if (prepared.answer) {
          onNext(prepared.answer);
        }

        return prepared.answer !== null;
      },
      skip: (stop: GoalStop) => skipStop({ goalId, stop }),
      start: (input: Omit<TappedStop, "goalId">) => startStop({ ...input, goalId }),
      startStop,
    }),
    [goalId, learner, onNext, skipStop, startStop],
  );
}
