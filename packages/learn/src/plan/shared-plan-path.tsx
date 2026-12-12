"use client";

import { type PathLinkOutline } from "@zoonk/core/plans/plan-link-contract";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { ListRowChevronSpace } from "../_components/list-group";
import {
  PATH_ROW_CLASS,
  PATH_ROW_LEADING_CLASS,
  PathRowBody,
} from "../journey/journey-phase-events";
import { PhaseTitleText } from "../journey/path-phase-row";
import { PhaseNode, RailLine, railProps } from "../journey/rail";
import { useLessonCount } from "./use-bases-texts";
import { usePhaseName } from "./use-phase-name";

type SharedPhase = PathLinkOutline["phases"][number];

function SharedPhaseRow({
  alignChevron,
  edge,
  index,
  phase,
  showLessonCounts,
}: {
  alignChevron: boolean;
  edge?: "end" | "start";
  index: number;
  phase: SharedPhase;
  showLessonCounts: boolean;
}) {
  const phaseName = usePhaseName();
  const lessonCount = useLessonCount();
  const name = phaseName({ index, kind: "learn", name: phase.name });

  const columns = (
    <>
      <span className={PATH_ROW_LEADING_CLASS} data-slot="path-row-mark">
        <PhaseNode mark="untouched" />
      </span>
      <PathRowBody
        value={
          showLessonCounts && (
            <span className="text-muted-foreground font-mono tabular-nums">
              {lessonCount(phase.lessons)}
            </span>
          )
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

/** A shared plan's phases on the rail, each one's milestone behind its chevron. Nobody has walked it yet. */
export function SharedPlanPath({
  phases,
  showLessonCounts,
}: {
  phases: readonly SharedPhase[];
  showLessonCounts: boolean;
}) {
  const t = useExtracted();
  const alignChevron = phases.some((phase) => phase.milestone);
  const lastIndex = phases.length - 1;

  return (
    <ol aria-label={t("Phases")} className="flex flex-col" data-slot="shared-plan-path">
      {phases.map((phase, index) => (
        <SharedPhaseRow
          alignChevron={alignChevron}
          edge={getEdge(index, lastIndex)}
          index={index}
          // oxlint-disable-next-line react/no-array-index-key -- A shared plan's phases are fixed; their order is their identity.
          key={index}
          phase={phase}
          showLessonCounts={showLessonCounts}
        />
      ))}
    </ol>
  );
}
