"use client";

import { type LessonQuestionResource } from "@zoonk/core/lesson-questions/contract";
import {
  type TeachingChangeView,
  type TutorFigureView,
} from "@zoonk/core/lesson-questions/teaching-change-contract";
import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { StatusRegion } from "@zoonk/learn/_components/status-region";
import { SURFACE_CLASS } from "@zoonk/learn/_components/surface";
import {
  TUTOR_CARD_WIDTH_CLASS,
  useTutorActionVariant,
} from "@zoonk/learn/conversation/tutor-offer-card";
import { UndoRefusedNote } from "@zoonk/learn/plan/undo-refused-note";
import { Button } from "@zoonk/ui/components/button";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { LayersIcon, RouteIcon, SmartphoneIcon, Undo2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useRef, useState, useTransition } from "react";
import { ActivityExplore } from "../activities/activity-explore";
import { useLessonQuestionController } from "./lesson-question-provider";

/**
 * In the laptop panel a drawing leaves the buddy's avatar indent (size-8 and gap-3) and, in a card,
 * the card's padding, so it gets the panel's whole width; the phone sheet keeps its layout.
 */
const DOCKED_WIDE_CLASS =
  "in-data-[slot=tutor-docked-conversation]:-ms-11 in-data-[slot=tutor-docked-conversation]:w-[calc(100%+2.75rem)]";

const DOCKED_BLEED_CLASS = "in-data-[slot=tutor-docked-conversation]:-mx-4";

type Form = TeachingChangeView["forms"][number];
type Reach = TeachingChangeView["reach"][number];

function useFormName(): (form: Form) => string {
  const t = useExtracted();

  return (form) => {
    switch (form) {
      case "diagram":
      case "explorable":
        return t("Diagrams");
      case "table":
        return t("Tables");
      case "chart":
        return t("Charts");
      case "timeline":
        return t("Timelines");
      case "workedSteps":
        return t("Worked steps");
      case "code":
        return t("Code");
      case "scene":
        return t("Pictures");
      default:
        return form satisfies never;
    }
  };
}

function ReachMarks({ reach }: { reach: readonly Reach[] }) {
  const t = useExtracted();

  const marks = {
    lessons: { icon: LayersIcon, label: t("Next lessons") },
    plan: { icon: RouteIcon, label: t("Plan") },
    screen: { icon: SmartphoneIcon, label: t("This screen") },
  } satisfies Record<Reach, { icon: typeof LayersIcon; label: string }>;

  return (
    <ul className="text-muted-foreground flex flex-wrap gap-x-5 gap-y-1 text-sm">
      {reach.map((part) => {
        const { icon: Icon, label } = marks[part];

        return (
          <li className="flex items-center gap-1.5" key={part}>
            <Icon aria-hidden="true" className="size-4" />
            {label}
          </li>
        );
      })}
    </ul>
  );
}

/** Holds the drawing's final size while it's drawn and checked, so nothing moves when it lands. */
function FigureFrame({ figure, labelId }: { figure: TutorFigureView; labelId: string }) {
  const t = useExtracted();

  if (figure.status === "failed") {
    return null;
  }

  if (figure.status === "drawing" || !figure.content) {
    return (
      <div className="bg-muted/40 flex flex-col gap-3 rounded-xl p-4">
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-18 w-1/2" />
        <Skeleton className="aspect-8/5 w-full rounded-xl" />
        <Skeleton className="h-40 w-full rounded-xl" />
        <span className="sr-only">{t("Drawing it…")}</span>
      </div>
    );
  }

  return <ActivityExplore content={figure.content} labelId={labelId} />;
}

/** A drawing the answer carries on its own, with no change to apply. */
export function TutorFigure({ figure }: { figure: TutorFigureView }) {
  const labelId = useId();
  const t = useExtracted();

  if (figure.status === "failed") {
    return null;
  }

  return (
    <figure className={cn(TUTOR_CARD_WIDTH_CLASS, DOCKED_WIDE_CLASS, "flex flex-col gap-2")}>
      <figcaption className="sr-only" id={labelId}>
        {t("Drawing")}
      </figcaption>
      <FigureFrame figure={figure} labelId={labelId} />
    </figure>
  );
}

function useDecision({
  cardRef,
  change,
  question,
}: {
  cardRef: React.RefObject<HTMLElement | null>;
  change: TeachingChangeView;
  question: LessonQuestionResource;
}) {
  const { decideTeachingChange } = useLessonQuestionController();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<"failed" | "refused" | null>(null);

  const decide = (status: "applied" | "undone") => {
    setError(null);

    startTransition(async () => {
      const { data: result } = await safeAsync(() =>
        decideTeachingChange({
          change,
          questionId: question.id,
          quote: question.planChange?.quote ?? null,
          status,
        }),
      );

      setError(result === "saved" ? null : (result ?? "failed"));
      cardRef.current?.focus();
    });
  };

  return { decide, error, isPending };
}

function useStatusLine(status: TeachingChangeView["status"]): string | null {
  const t = useExtracted();
  return status === "undone" ? t("Undone. Your lessons stay as they were.") : null;
}

/**
 * A change to how the goal's lessons teach: it leads with the screen drawn in the new form, marks
 * what it reaches, and changes nothing until Apply, which shows only once the drawing passed its
 * checks.
 */
export function TutorTeachingCard({
  change,
  plan,
  question,
}: {
  change: TeachingChangeView;
  /** The question's plan change, drawn without its own buttons since this card's answer applies and undoes it. */
  plan: React.ReactNode;
  question: LessonQuestionResource;
}) {
  const titleId = useId();
  const cardRef = useRef<HTMLElement>(null);
  const t = useExtracted();
  const formName = useFormName();
  const variant = useTutorActionVariant("default");
  const statusLine = useStatusLine(change.status);
  const { decide, error, isPending } = useDecision({ cardRef, change, question });
  const [lead] = change.forms;
  const { figure } = question;

  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        SURFACE_CLASS,
        TUTOR_CARD_WIDTH_CLASS,
        DOCKED_WIDE_CLASS,
        "focus-visible:ring-ring/50 flex flex-col gap-4 p-4 outline-none focus-visible:ring-[3px]",
      )}
      data-status={change.status}
      ref={cardRef}
      tabIndex={-1}
    >
      <h3 className="text-sm leading-snug font-semibold" id={titleId}>
        {lead ? formName(lead) : change.text}
      </h3>

      {figure && change.reach.includes("screen") && (
        <div className={DOCKED_BLEED_CLASS}>
          <FigureFrame figure={figure} labelId={titleId} />
        </div>
      )}

      <ReachMarks reach={change.reach} />

      {plan}

      <StatusRegion className="text-muted-foreground text-sm">{statusLine}</StatusRegion>

      {change.status === "proposed" && change.canApply && (
        <Button
          className="w-full"
          disabled={isPending}
          focusableWhenDisabled
          onClick={() => decide("applied")}
          variant={variant}
        >
          {t("Apply")}
        </Button>
      )}

      {error === "refused" && <UndoRefusedNote />}

      {change.status === "applied" && error !== "refused" && (
        <div className="self-start">
          <Button
            busy={isPending}
            icon={<Undo2Icon aria-hidden="true" />}
            onClick={() => decide("undone")}
            size="sm"
            variant="outline"
          >
            {t("Undo")}
          </Button>
        </div>
      )}

      {error === "failed" && <ChangeSaveError />}
    </section>
  );
}
