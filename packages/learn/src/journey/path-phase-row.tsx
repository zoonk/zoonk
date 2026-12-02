"use client";

import { type PlanPhaseView } from "@zoonk/core/plans/plan-view-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { usePlanScreen } from "../plan/plan-context";
import { usePhaseName } from "../plan/use-phase-name";
import { LeftOutTopicsLine } from "../syllabus/left-out-topics";
import { namesModules } from "../syllabus/names-modules";
import { ReasonText } from "../syllabus/topic-note";

/** A row's end: when the phase ends, on the edge every row's value ends on. */
export const PHASE_END_CLASS = "text-muted-foreground text-right text-xs";

function isLeftOut(phase: PlanPhaseView): boolean {
  return (
    phase.state === "leftOut" ||
    phase.state === "unfinished" ||
    phase.challengeLeftOut ||
    phase.leftOut.length > 0
  );
}

function PhaseLeftOut({ phase }: { phase: PlanPhaseView }) {
  const t = useExtracted();
  const lessons = phase.lessonsTotal - phase.lessonsDone;
  const { goal } = usePlanScreen();

  if (phase.state === "leftOut") {
    // The skipped mark says a phase the learner knows or took out; only time is said in words.
    return (
      <span className={cn(phase.notPlannedReason !== "time" && "sr-only")}>
        <ReasonText isModule={namesModules(goal.kind)} reason={phase.notPlannedReason} />
      </span>
    );
  }

  if (phase.state === "unfinished" && lessons > 0) {
    return (
      <span className="text-muted-foreground text-xs">
        {t("{count, plural, one {# lesson not studied} other {# lessons not studied}}", {
          count: lessons,
        })}
      </span>
    );
  }

  if (!phase.challengeLeftOut) {
    return <LeftOutTopicsLine count={phase.leftOut.length} />;
  }

  return (
    <span className="text-muted-foreground text-xs">
      {goal.kind === "language"
        ? t("The call isn't in your plan")
        : t("The Trickster isn't in your plan")}
    </span>
  );
}

function PhaseMeta({ phase }: { phase: PlanPhaseView }) {
  return isLeftOut(phase) ? <PhaseLeftOut phase={phase} /> : null;
}

function usePhaseState() {
  const t = useExtracted();

  return (phase: Pick<PlanPhaseView, "state">, { isNext = false } = {}): string => {
    if (phase.state === "current") {
      return t(", you are here");
    }

    if (isNext) {
      return t(", up next");
    }

    return phase.state === "done" ? t(", done") : "";
  };
}

/**
 * A phase with a milestone is named by what the learner can do once it's done, on its band, its
 * row and its sheet alike, so a screen never shows a phase under two names.
 */
export function usePhaseRowName() {
  const phaseName = usePhaseName();
  const { plan } = usePlanScreen();

  return (phase: PlanPhaseView): string =>
    phase.milestone ?? phaseName(phase, { mocksRequirePlus: plan.access.mocksRequirePlus });
}

/**
 * One run of words: a browser reads hidden text as its own block, so a band named from its parts
 * read "Phase 3 , you are here".
 */
export function usePhaseLabel() {
  const phaseRowName = usePhaseRowName();
  const phaseState = usePhaseState();

  return (phase: PlanPhaseView): string => `${phaseRowName(phase)}${phaseState(phase)}`;
}

const FINAL_WORD_PAIR = /(?<=\s)\S+\s+\S+$/u;

export function PhaseTitleText({ name }: { name: string }) {
  const phrase = FINAL_WORD_PAIR.exec(name)?.[0];

  if (!phrase) {
    return name;
  }

  return (
    <>
      {name.slice(0, -phrase.length)}
      <span className="contents @max-[8rem]/path-words:inline-block @max-[8rem]/path-words:max-w-full">
        {phrase}
      </span>
    </>
  );
}

export function PhaseName({
  byPlace = false,
  isNext = false,
  phase,
}: {
  byPlace?: boolean;
  isNext?: boolean;
  phase: PlanPhaseView;
}) {
  const phaseName = usePhaseName();
  const phaseRowName = usePhaseRowName();
  const phaseState = usePhaseState();
  const name = phaseRowName(phase);
  const state = phaseState(phase, { isNext });

  return (
    <>
      <span
        className={cn(
          "font-semibold tracking-[-0.01em]",
          (phase.state === "done" || phase.state === "leftOut") && "text-muted-foreground",
        )}
      >
        {byPlace && !phase.milestone && phase.state !== "current" ? (
          <>
            <span className="in-data-panel-open:hidden">
              <PhaseTitleText name={name} />
            </span>
            <span className="hidden in-data-panel-open:inline">
              {phaseName(phase, { byPlace })}
            </span>
          </>
        ) : (
          <PhaseTitleText name={name} />
        )}
        {state && <span className="sr-only">{state}</span>}
      </span>
      <PhaseMeta phase={phase} />
    </>
  );
}
