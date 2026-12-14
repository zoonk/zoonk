"use client";

import { Button } from "@zoonk/ui/components/button";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { FlagIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ExamDateReadout } from "../_components/exam-date";
import { PhasesMeter, getPhaseParts } from "../_components/phases-meter";
import { usePlanScreen } from "../plan/plan-context";
import { ExamDateSheet } from "../plan/plan-exam-date";
import { usePhaseName } from "../plan/use-phase-name";
import { findOwnChapter, isNamedLikeAChapter, listWalkedPhases } from "./path-phases";
import { type JourneyStanding } from "./standing-sheet";

/** A readout over the plan's meter. */
export const READOUT_CLASS = "text-readout text-[2.5rem] leading-none";

/**
 * A readout that opens its own sheet, its ink on the column's edges. Beside another, it takes the
 * row's height and keeps its words on the row's bottom.
 */
export const READOUT_BUTTON_CLASS =
  "hover:bg-muted/70 held-pressed:bg-muted focus-visible:ring-ring/50 -m-2 flex min-h-11 min-w-0 flex-col justify-end rounded-lg p-2 text-left transition-colors outline-none focus-visible:ring-[3px]";

/** The exam's day, or the way to add it while nobody knows it. Both open the date's sheet. */
function ExamDay() {
  const t = useExtracted();
  const [open, setOpen] = useState(false);
  const { examDate } = usePlanScreen().plan;

  if (!examDate) {
    return null;
  }

  return (
    <>
      {examDate.date ? (
        <button
          aria-haspopup="dialog"
          className={READOUT_BUTTON_CLASS}
          data-slot="plan-exam-day"
          onClick={() => setOpen(true)}
          type="button"
        >
          <ExamDateReadout examDate={examDate} />
        </button>
      ) : (
        <Button
          aria-haspopup="dialog"
          className="self-end"
          icon={<FlagIcon aria-hidden="true" />}
          onClick={() => setOpen(true)}
          size="sm"
          variant="outline"
        >
          {t("Add exam date")}
        </Button>
      )}

      <ExamDateSheet onOpenChange={setOpen} open={open} />
    </>
  );
}

/** Beside an exam goal's measure: the exam's day. */
export function PlanTopEnd() {
  const { goal } = usePlanScreen();
  return goal.kind === "exam" ? <ExamDay /> : null;
}

/** An exam's preparation as one bar; any other plan's phases, each as wide as its lessons. */
export function PlanMeter({ standing }: { standing: JourneyStanding | null }) {
  const { goal, plan } = usePlanScreen();
  const phaseName = usePhaseName();

  if (standing?.kind === "preparation" && standing.forExam) {
    return (
      <Meter className="mt-3">
        <MeterFill className="bg-success" share={standing.preparation.value} />
      </Meter>
    );
  }

  if (goal.kind === "exam") {
    return null;
  }

  const phases = listWalkedPhases(plan.phases);
  const parts = getPhaseParts(phases);
  const current = phases.find((phase) => phase.state === "current");

  const active = current && { name: phaseName(current), phase: current };
  const byPlace = active && !findOwnChapter(active) && isNamedLikeAChapter(active);

  return parts.length > 0 ? (
    <>
      <PhasesMeter className="mt-3" parts={parts} />
      {current && (
        <p className="text-muted-foreground mt-1.5 text-sm">
          {current.milestone ?? phaseName(current, { byPlace })}
        </p>
      )}
    </>
  ) : null;
}
