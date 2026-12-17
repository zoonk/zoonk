"use client";

import { type OnboardingDraftView } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { BookOpenIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type LineStop, StopsLine } from "../../_components/stops-line";
import { SURFACE_CLASS } from "../../_components/surface";
import { useFormatDuration } from "../../_utils/time-format";
import { SampleLessons, useSampleLessons } from "../../sample-lessons/sample-lessons";
import { LessonOneFacts, ReadyMark, WaitPanel } from "../../wait/wait-strip";
import { type GoalError } from "../goal-errors";
import { type GoalLimit } from "../onboarding-actions";
import {
  OnboardingColumn,
  OnboardingHeading,
  OnboardingPrimaryButton,
  OnboardingTitle,
} from "../onboarding-frame";
import { type UnderstandingDraft } from "../understood/understanding-draft";
import { useCardLimit } from "../understood/understood-limit";
import { GoalLimitBar } from "./goal-limit-notice";
import { GoalActions, GoalErrorMessage } from "./goal-outcomes";

const CARD_CLASS = cn(
  SURFACE_CLASS,
  "group/busy press hover:bg-muted/40 focus-visible:ring-ring/50 flex w-full flex-col gap-4 p-4 text-left outline-none [--press-scale:0.99] focus-visible:ring-[3px] aria-disabled:pointer-events-none",
);

const PLAN_STOPS: readonly LineStop[] = [
  { kind: "lesson", state: "later" },
  { kind: "lesson", state: "later" },
  { kind: "practice", state: "later" },
  { kind: "lesson", state: "later" },
];

/**
 * A plan as a picture: the line of stops every plan is drawn with, before there are any. Each of its
 * four stops sits in the middle of its quarter, so the line reaches back until the first one starts
 * on the column's edge.
 */
function PlanLine() {
  return (
    <span aria-hidden="true" className="-ms-[calc(100%/7-1rem)] flex">
      <StopsLine label="" onward stops={PLAN_STOPS} />
    </span>
  );
}

/** What the learner's press makes of the goal, besides making it. */
export type GoalStart = { kind: "play" | "tailor" | "wait" } | { kind: "sample"; lessonId: string };

type Press = { onPress: () => void; pressed: boolean; waits: boolean };

function LessonCard({
  opening,
  onPress,
  pressed,
  waits,
}: Press & { opening: NonNullable<OnboardingDraftView["opening"]> }) {
  const t = useExtracted();

  return (
    <button
      aria-busy={pressed || undefined}
      aria-disabled={waits || undefined}
      className={CARD_CLASS}
      data-slot="opening-card"
      onClick={waits ? undefined : onPress}
      type="button"
    >
      <span className="flex items-center justify-between gap-3">
        <ReadyMark />
        <span className="text-success-text flex items-center gap-1.5 text-xs font-medium">
          <span aria-hidden="true" className="bg-success size-2 rounded-full" />
          {t({ description: "A lesson that can be opened at once.", message: "Ready now" })}
        </span>
      </span>
      <span className="flex flex-col gap-1">
        <span className="text-base font-semibold wrap-break-word">{opening.title}</span>
        <LessonOneFacts minutes={opening.minutes} />
      </span>
    </button>
  );
}

function useTailorFacts() {
  const t = useExtracted();
  const formatDuration = useFormatDuration();

  return ({ minutes, questions, testMinutes }: NonNullable<OnboardingDraftView["tailor"]>) => {
    const values = { questions, time: formatDuration(Math.max(1, minutes)) };

    return testMinutes === null
      ? t(
          "{questions, plural, =0 {# questions} one {# question} other {# questions}} · about {time}",
          values,
        )
      : t(
          "{questions, plural, =0 {A level test} one {# question and a level test} other {# questions and a level test}} · about {time}",
          values,
        );
  };
}

function TailorCard({
  onPress,
  pressed,
  tailor,
  waits,
}: Press & { tailor: NonNullable<OnboardingDraftView["tailor"]> }) {
  const t = useExtracted();
  const facts = useTailorFacts();

  return (
    <button
      aria-busy={pressed || undefined}
      aria-disabled={waits || undefined}
      className={CARD_CLASS}
      data-slot="tailor-card"
      onClick={waits ? undefined : onPress}
      type="button"
    >
      <PlanLine />
      <span className="flex items-end gap-3">
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-base font-semibold wrap-break-word">
            {t("Tailor my plan first")}
          </span>
          <span className="text-muted-foreground font-mono text-xs tabular-nums">
            {facts(tailor)}
          </span>
        </span>
        <RowChevron />
      </span>
    </button>
  );
}

/** Lesson 1 before anyone asked for it: a hollow stop, and how long it takes. */
function UnwrittenLesson({ isExam, minutes }: { isExam: boolean; minutes: number | null }) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();

  return (
    <WaitPanel>
      <div className="flex items-center gap-3 p-3">
        <span
          aria-hidden="true"
          className="border-input text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-dashed"
        >
          <BookOpenIcon className="size-4" />
        </span>
        <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
          <span className="text-sm font-medium">{t("Lesson 1")}</span>
          {minutes !== null && (
            <span className="text-muted-foreground font-mono text-xs tabular-nums">
              {isExam
                ? t("about {time} to prepare", { time: formatDuration(minutes) })
                : t("about {time} to write", { time: formatDuration(minutes) })}
            </span>
          )}
        </span>
      </div>
    </WaitPanel>
  );
}

/** While lesson 1 has to be written: what to play meanwhile, or the plan's line where there's nothing. */
function Meanwhile({
  disabled,
  except,
  onPlay,
}: Pick<React.ComponentProps<typeof SampleLessons>, "disabled" | "except" | "onPlay">) {
  return useSampleLessons(except).length > 0 ? (
    <SampleLessons disabled={disabled} except={except} onPlay={onPlay} />
  ) : (
    <PlanLine />
  );
}

function isTailorable(
  tailor: OnboardingDraftView["tailor"],
): tailor is NonNullable<OnboardingDraftView["tailor"]> {
  return tailor !== null && (tailor.questions > 0 || tailor.testMinutes !== null);
}

function getPressedSample(start: GoalStart | null): string | null {
  return start?.kind === "sample" ? start.lessonId : null;
}

/**
 * The goal as it was read, and how to start it: lesson 1 at once beside the whole setup, or, while
 * lesson 1 has to be written, the lessons to play meanwhile. Nothing is made until a press.
 */
export function GoalChoice({
  card,
  draft,
  error,
  goalLimit,
  hasAccount,
  isCreating,
  onStart,
  signUpHref,
}: {
  card: UnderstandingDraft;
  draft: Pick<OnboardingDraftView, "opening" | "preparationMinutes" | "tailor">;
  error: GoalError | null;
  goalLimit: GoalLimit | null;
  hasAccount: boolean;
  isCreating: boolean;
  onStart: (start: GoalStart) => void;
  signUpHref: string;
}) {
  const t = useExtracted();
  const [started, setStarted] = useState<GoalStart | null>(null);
  const { cardError, plusLimit } = useCardLimit({ draft: card, error, goalLimit, hasAccount });
  const goal = card.goals[0]?.draft;
  const { opening, preparationMinutes, tailor } = draft;
  const blocked = Boolean(plusLimit) || Boolean(cardError?.needsAccount);
  const waits = isCreating || blocked;
  const main = opening ? "play" : "wait";

  const start = (next: GoalStart) => {
    setStarted(next);
    onStart(next);
  };

  const isOnItsWay = (kind: GoalStart["kind"]) => isCreating && started?.kind === kind;

  return (
    <OnboardingColumn
      bar={
        plusLimit ? (
          <GoalLimitBar limit={plusLimit} words />
        ) : (
          <GoalActions error={cardError} signUpHref={signUpHref}>
            <OnboardingPrimaryButton
              busy={isOnItsWay(main)}
              disabled={isCreating}
              onClick={() => start({ kind: main })}
            >
              {opening
                ? t({
                    description:
                      "[play-lesson] Button that opens the first lesson, written already, to study it now. Not audio or a game.",
                    id: "playLesson",
                    message: "Play",
                  })
                : t({
                    description:
                      "Button that asks for the learner's first lesson, which is then written for them.",
                    message: "Get lesson 1",
                  })}
            </OnboardingPrimaryButton>
          </GoalActions>
        )
      }
    >
      <OnboardingHeading>
        <OnboardingTitle>{goal?.displayName ?? goal?.title}</OnboardingTitle>
      </OnboardingHeading>

      {opening ? (
        <div className="flex flex-col gap-3">
          <LessonCard
            onPress={() => start({ kind: "play" })}
            opening={opening}
            pressed={isOnItsWay("play")}
            waits={waits}
          />
          {isTailorable(tailor) && (
            <TailorCard
              onPress={() => start({ kind: "tailor" })}
              pressed={isOnItsWay("tailor")}
              tailor={tailor}
              waits={waits}
            />
          )}
        </div>
      ) : (
        <>
          <UnwrittenLesson isExam={goal?.kind === "exam"} minutes={preparationMinutes} />
          <Meanwhile
            disabled={waits}
            except={goal?.targetLanguage}
            onPlay={{
              play: (lessonId) => start({ kind: "sample", lessonId }),
              playing: isCreating ? getPressedSample(started) : null,
            }}
          />
        </>
      )}

      {!plusLimit && <GoalErrorMessage error={cardError} />}
    </OnboardingColumn>
  );
}
