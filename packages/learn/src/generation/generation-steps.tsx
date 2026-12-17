"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { ListGroup, ListRow, ListRowLeading, ListRowTitle } from "../_components/list-group";
import { StatusMark } from "../_components/status-mark";
import { type PhaseStatus, getPhaseProgress } from "./_utils/phase-progress";
import { type GenerationKind, getGenerationKind } from "./generation-kinds";
import { type GenerationRun } from "./generation-run";
import { PhaseStatusText } from "./generation-wait";
import { useGenerationCopy } from "./use-generation-copy";

const MARK: Readonly<Record<PhaseStatus, React.ComponentProps<typeof StatusMark>["status"]>> = {
  active: "next",
  completed: "done",
  failed: "todo",
  pending: "todo",
};

/** A run's steps, each where it stands. How long is left is the strip's they open from. */
export function GenerationSteps({ kind, run }: { kind: GenerationKind; run: GenerationRun }) {
  const copy = useGenerationCopy(kind);
  const { phases } = getPhaseProgress({ definition: getGenerationKind(kind), run });
  const labels: Partial<Record<string, { label: string }>> = copy.phases;

  return (
    <ListGroup aria-label={copy.name} as="ol" data-slot="generation-steps">
      {phases.map((phase) => (
        <li key={phase.id}>
          <ListRow className="min-h-control items-center">
            <ListRowLeading>
              <StatusMark status={MARK[phase.status]} />
            </ListRowLeading>
            <ListRowTitle className={cn(phase.status === "pending" && "text-muted-foreground")}>
              {labels[phase.id]?.label}
              <PhaseStatusText status={phase.status} />
            </ListRowTitle>
          </ListRow>
        </li>
      ))}
    </ListGroup>
  );
}
