"use client";

import { Button } from "@zoonk/ui/components/button";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { EditOwnLinks, StepOwnLinks } from "./own-links";
import { type PlanView, STEP_PICTURES, findRoomChange } from "./plan-parts";
import { PlanSheet } from "./plan-sheet";
import { StepLinks } from "./step-links";
import { StepWords } from "./step-words";
import { usePlanLinks } from "./use-plan-links";

/** One step over the plan: what to do, what to say, and what opens from it. The arrows go through them all. */
export function StepSheet({
  at,
  language,
  onAt,
  onClose,
  view,
}: {
  at: number;
  language: string;
  onAt: (at: number) => void;
  onClose: () => void;
  view: PlanView;
}) {
  const t = useExtracted();
  const linkChanges = usePlanLinks(view);
  const { page, seen } = view;
  const { content } = page;
  const step = content?.plan.steps[at];

  if (!content || !step) {
    return null;
  }

  const { plan } = content;
  const { room, students } = seen.class;

  return (
    <PlanSheet
      foot={
        <div className="flex w-full justify-end gap-2">
          <Button
            aria-label={t("Previous step")}
            disabled={at === 0}
            onClick={() => onAt(at - 1)}
            size="icon-lg"
            variant="outline"
          >
            <ChevronLeftIcon aria-hidden="true" className="rtl:rotate-180" />
          </Button>
          <Button
            aria-label={t("Next step")}
            disabled={at === plan.steps.length - 1}
            onClick={() => onAt(at + 1)}
            size="icon-lg"
            variant="outline"
          >
            <ChevronRightIcon aria-hidden="true" className="rtl:rotate-180" />
          </Button>
        </div>
      }
      kind={STEP_PICTURES[step.kind]}
      line={t({
        description: "Which step of a class it is and how long it takes, such as “2 of 5, 17 min”.",
        message: "{at, number} of {of, number}, {minutes, number} min",
        values: { at: at + 1, minutes: step.minutes, of: plan.steps.length },
      })}
      onClose={onClose}
      title={<span lang={language}>{step.title}</span>}
    >
      <StepWords
        activity={plan.activity}
        change={findRoomChange({ index: at, plan, room })}
        language={language}
        step={step}
        students={students}
      />
      <StepLinks kind={step.kind} page={page} seen={seen} />
      {linkChanges ? (
        <EditOwnLinks changes={linkChanges} links={content.links} step={at} />
      ) : (
        <StepOwnLinks links={content.links} step={at} />
      )}
    </PlanSheet>
  );
}
