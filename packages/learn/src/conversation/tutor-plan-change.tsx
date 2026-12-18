"use client";

import {
  type PlanChangeAnswer,
  type PlanChangeDecision,
} from "@zoonk/core/plans/plan-decision-contract";
import { type PathChangeView } from "@zoonk/core/plans/plan-path-view-contract";
import { type PlanChangeView } from "@zoonk/core/plans/plan-view-contract";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { Undo2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useRef, useState, useTransition } from "react";
import { ChangeSaveError } from "../_components/save-error";
import { StatusRegion } from "../_components/status-region";
import { SURFACE_CLASS } from "../_components/surface";
import { PlanEffectDiff } from "../plan-diff/plan-effect-diff";
import { useChangeWords, useOfficialDateLine } from "../plan/use-change-sentence";
import { TutorDeepenRows } from "./tutor-deepen-rows";
import { TutorMockRows } from "./tutor-mock-rows";
import { TUTOR_CARD_WIDTH_CLASS, useTutorActionVariant } from "./tutor-offer-card";

type Decision = Extract<PlanChangeDecision["status"], "applied" | "declined" | "undone">;

/** Resolves to the change as it stands now, or null when it wasn't saved. */
export type DecideTutorPlanChange = (answer: PlanChangeAnswer) => Promise<PathChangeView | null>;

function useStatusLine(change: PlanChangeView): string | null {
  const t = useExtracted();

  switch (change.status) {
    case "declined":
      return t("Your plan stays as it was.");
    case "undone":
      return t("Undone. Your plan is back as it was.");
    case "replaced":
      return t("A newer suggestion replaced this one.");
    case "applied":
      return change.deepen ? t("Your plan changed.") : null;
    case "proposed":
      return null;
    default:
      return change.status satisfies never;
  }
}

function useAnswer({
  cardRef,
  change,
  decide,
  onAnswered,
}: {
  cardRef: React.RefObject<HTMLElement | null>;
  change: PlanChangeView;
  decide: DecideTutorPlanChange;
  onAnswered: (change: PlanChangeView) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  const [repriced, setRepriced] = useState(false);

  const answer = (status: Decision) => {
    setFailed(false);

    startTransition(async () => {
      const { data: answered } = await safeAsync(() =>
        untilNavigation(decide({ changeId: change.id, quote: change.quote, status })),
      );

      if (answered === LEFT) {
        return;
      }

      if (!answered) {
        setFailed(true);
        return;
      }

      // Accepted, and still waiting: its numbers moved, so it asks again with today's.
      setRepriced(status === "applied" && answered.status === "proposed");

      onAnswered({
        ...change,
        canApply: answered.canApply,
        canUndo: answered.canUndo,
        effect: answered.effect,
        quote: answered.quote ?? change.quote,
        status: answered.status,
      });
      // The buttons leave with the answer, so focus stays on the card that says how it went.
      cardRef.current?.focus();
    });
  };

  return { answer, failed, isPending, repriced };
}

function ChangeActions({
  answer,
  canUndo,
  canApply,
  isPending,
  overridesNotice,
  status,
}: {
  answer: (status: Decision) => void;
  canUndo: boolean;
  canApply: boolean;
  isPending: boolean;
  overridesNotice: boolean;
  status: PlanChangeView["status"];
}) {
  const t = useExtracted();

  const variant = useTutorActionVariant("default");

  if (status === "proposed") {
    return (
      <div className="flex gap-2">
        {canApply && (
          <Button
            className="min-w-0 flex-1"
            disabled={isPending}
            focusableWhenDisabled
            onClick={() => answer("applied")}
            variant={variant}
            size="sm"
          >
            <span className="truncate">
              {overridesNotice ? t("Use my date") : t("Change my plan")}
            </span>
          </Button>
        )}
        <Button
          className="min-w-0"
          disabled={isPending}
          focusableWhenDisabled
          onClick={() => answer("declined")}
          size="sm"
          variant="outline"
        >
          <span className="truncate">
            {overridesNotice ? t("Keep official date") : t("Not now")}
          </span>
        </Button>
      </div>
    );
  }

  if (status === "applied" && canUndo) {
    return (
      <div className="self-start">
        <Button
          busy={isPending}
          icon={<Undo2Icon aria-hidden="true" />}
          size="sm"
          onClick={() => answer("undone")}
          variant="outline"
        >
          {t("Undo")}
        </Button>
      </div>
    );
  }

  return null;
}

const STANDALONE_CARD = {
  className: cn(
    SURFACE_CLASS,
    TUTOR_CARD_WIDTH_CLASS,
    "focus-visible:ring-ring/50 p-3 outline-none focus-visible:ring-[3px]",
  ),
  heading: "h3",
  tabIndex: -1,
} as const;

/** Inside the change card that applies it: that card's surface, title and buttons stand for it. */
const EMBEDDED_CARD = { className: undefined, heading: "h4", tabIndex: undefined } as const;

export function TutorPlanChange({
  change,
  decide,
  embedded = false,
  lessonId,
  onAnswered,
}: {
  change: PlanChangeView;
  embedded?: boolean;
  lessonId?: string;
  decide: DecideTutorPlanChange;
  onAnswered: (change: PlanChangeView) => void;
}) {
  const titleId = useId();
  const cardRef = useRef<HTMLElement>(null);
  const words = useChangeWords()(change);
  const officialDate = useOfficialDateLine()(change);
  const statusLine = useStatusLine(change);

  const { answer, failed, isPending, repriced } = useAnswer({
    cardRef,
    change,
    decide,
    onAnswered,
  });

  const proposed = change.status === "proposed";
  const applied = change.status === "applied";
  const deepen = change.deepen;
  const operation = change.operations.find((edit) => edit.kind === "deepenTopic");
  const sameLesson = Boolean(operation && lessonId === operation.anchorLessonId);
  const card = embedded ? EMBEDDED_CARD : STANDALONE_CARD;
  const Heading = card.heading;

  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        card.className,
        change.status === "replaced" && "text-muted-foreground",
        "flex flex-col gap-3",
      )}
      data-status={change.status}
      ref={cardRef}
      tabIndex={card.tabIndex}
    >
      <div className="flex flex-col gap-1">
        <Heading aria-live="polite" className="text-sm leading-snug font-semibold" id={titleId}>
          {deepen?.topic ?? words.title}
        </Heading>

        {!deepen &&
          words.why.map((line) => (
            <p className="text-muted-foreground text-sm leading-snug" key={line}>
              {line}
            </p>
          ))}
      </div>
      {proposed && <TutorMockRows operations={change.operations} />}
      {proposed && deepen && <TutorDeepenRows deepen={deepen} sameLesson={sameLesson} />}
      {(proposed || applied) && (
        <PlanEffectDiff
          effect={change.effect}
          title={deepen?.topic ?? words.title}
          repriced={proposed && repriced}
          summary={!proposed || !deepen}
        />
      )}
      {officialDate && <p className="text-sm font-medium">{officialDate}</p>}

      <StatusRegion className="text-muted-foreground text-sm">{statusLine}</StatusRegion>

      {!embedded && (
        <ChangeActions
          answer={answer}
          canApply={change.canApply}
          canUndo={change.canUndo}
          isPending={isPending}
          overridesNotice={change.officialDate !== null}
          status={change.status}
        />
      )}

      {failed && <ChangeSaveError />}
    </section>
  );
}
