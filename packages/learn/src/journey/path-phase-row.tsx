"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { usePhaseName } from "../plan/use-phase-name";
import { type PathPhaseView, getPhaseMark } from "./path-phases";

function usePhaseState() {
  const t = useExtracted();

  return (phase: Pick<PathPhaseView, "lessonsDone" | "state">): string => {
    if (phase.state === "current") {
      return t(", you are here");
    }

    const mark = getPhaseMark(phase);

    if (mark === "finished") {
      return t(", done");
    }

    return mark === "started" ? t(", in progress") : "";
  };
}

/**
 * A phase with a milestone is named by what the learner can do once it's done, wherever it's
 * shown, so a screen never shows a phase under two names.
 */
function usePhaseRowName() {
  const phaseName = usePhaseName();

  return (phase: Pick<PathPhaseView, "index" | "kind" | "milestone" | "name">): string =>
    phase.milestone ?? phaseName(phase);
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
  phase,
}: {
  byPlace?: boolean;
  phase: Pick<PathPhaseView, "index" | "kind" | "lessonsDone" | "milestone" | "name" | "state">;
}) {
  const phaseName = usePhaseName();
  const name = usePhaseRowName()(phase);
  const numbered = byPlace && !phase.milestone;
  const state = usePhaseState()(phase);

  return (
    <span
      className={cn(
        "font-semibold tracking-[-0.01em]",
        phase.state === "done" && "text-muted-foreground",
      )}
    >
      {numbered ? (
        <>
          {phase.state !== "current" && (
            <span className="in-data-panel-open:hidden">
              <PhaseTitleText name={name} />
            </span>
          )}
          <span className={cn(phase.state !== "current" && "hidden in-data-panel-open:inline")}>
            {phaseName(phase, { byPlace })}
          </span>
        </>
      ) : (
        <PhaseTitleText name={name} />
      )}
      {state && <span className="sr-only">{state}</span>}
    </span>
  );
}
