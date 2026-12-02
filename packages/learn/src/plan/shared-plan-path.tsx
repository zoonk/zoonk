"use client";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { ListRowChevronSpace } from "../_components/list-group";
import { PhasesMeter } from "../_components/phases-meter";
import { useFormatDuration } from "../_utils/time-format";
import {
  PATH_ROW_CLASS,
  PATH_ROW_LEADING_CLASS,
  PathRowBody,
} from "../journey/journey-phase-events";
import { PHASE_END_CLASS, PhaseTitleText } from "../journey/path-phase-row";
import { PhaseNode, RailLine, railProps } from "../journey/rail";
import { usePhaseName } from "./use-phase-name";

const MINUTES_PER_HOUR = 60;

type SharedPhase = { hours: number; milestone: string | null; name: string };

/** About as long as the plan says: minutes under an hour, whole hours after. */
function toApproximateMinutes(hours: number): number {
  const minutes = Math.round(hours * MINUTES_PER_HOUR);
  return Math.max(1, minutes < MINUTES_PER_HOUR ? minutes : Math.round(hours) * MINUTES_PER_HOUR);
}

function SharedPhaseRow({
  alignChevron,
  edge,
  index,
  phase,
}: {
  alignChevron: boolean;
  edge?: "end" | "start";
  index: number;
  phase: SharedPhase;
}) {
  const phaseName = usePhaseName();
  const formatDuration = useFormatDuration();
  const name = phaseName({ index, kind: "learn", name: phase.name, short: null });

  const columns = (
    <>
      <span className={PATH_ROW_LEADING_CLASS} data-slot="path-row-mark">
        <PhaseNode state="upcoming" />
      </span>
      <PathRowBody
        value={
          <span className={PHASE_END_CLASS}>
            {formatDuration(toApproximateMinutes(phase.hours))}
          </span>
        }
      >
        <span className="font-semibold tracking-[-0.01em]">
          <PhaseTitleText name={name} />
        </span>
      </PathRowBody>
    </>
  );

  if (!phase.milestone) {
    return (
      <li>
        <div className={PATH_ROW_CLASS} data-slot="path-row" {...railProps("ahead", edge)}>
          {columns}
          {alignChevron && <ListRowChevronSpace />}
        </div>
      </li>
    );
  }

  return (
    <li>
      <Collapsible>
        <CollapsibleTrigger
          className={cn(PATH_ROW_CLASS, "hover:bg-muted/70")}
          data-slot="path-row"
          {...railProps("ahead", edge)}
        >
          {columns}
          <FoldChevron />
        </CollapsibleTrigger>

        <CollapsibleContent>
          <p className="text-muted-foreground relative py-1.5 ps-7 text-sm">
            {edge !== "end" && <RailLine state="ahead" />}
            {phase.milestone}
          </p>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

function getEdge(index: number, lastIndex: number): "end" | "start" | undefined {
  if (index === 0) {
    return "start";
  }

  return index === lastIndex ? "end" : undefined;
}

/**
 * A shared plan's phases as the Plan draws them: one meter sized by each phase's time, then the
 * phases on the rail, each one's milestone behind its chevron. Nobody has walked it yet.
 */
export function SharedPlanPath({ phases }: { phases: readonly SharedPhase[] }) {
  const t = useExtracted();
  const alignChevron = phases.some((phase) => phase.milestone);
  const lastIndex = phases.length - 1;

  return (
    <div className="flex flex-col gap-4">
      <PhasesMeter
        parts={phases.map((phase, index) => ({
          key: index,
          weight: toApproximateMinutes(phase.hours),
        }))}
      />

      <ol aria-label={t("Phases")} className="flex flex-col" data-slot="shared-plan-path">
        {phases.map((phase, index) => (
          <SharedPhaseRow
            alignChevron={alignChevron}
            edge={getEdge(index, lastIndex)}
            index={index}
            // oxlint-disable-next-line react/no-array-index-key -- A shared plan's phases are fixed; their order is their identity.
            key={index}
            phase={phase}
          />
        ))}
      </ol>
    </div>
  );
}
