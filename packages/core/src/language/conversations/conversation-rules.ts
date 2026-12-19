import { type CefrLevel } from "@zoonk/utils/cefr";
import { z } from "zod";
import { getPassMark } from "../../checkpoints/checkpoint-rules";
import { type CheckpointKind, EMPTY_OUTCOME, getOutcomeBonus } from "../../sessions/brain-power";

const CHECKPOINT_MINUTES: Readonly<Record<CefrLevel, number>> = {
  A1: 2,
  A2: 2,
  B1: 2,
  B2: 2,
  C1: 3,
  C2: 4,
};

const CALL_POINTS = 20;
const POINTS_PER_PART = 10;

export function getUnitCallMinutes(level: CefrLevel): number {
  return level === "A1" ? 1 : 2;
}

export function getCheckpointMinutes(level: CefrLevel): number {
  return CHECKPOINT_MINUTES[level];
}

export function getMetObjectives({
  labels,
  objectives,
}: {
  labels: readonly string[];
  objectives: readonly { label: string }[];
}): string[] {
  const met = new Set(labels);

  return objectives.map((objective) => objective.label).filter((label) => met.has(label));
}

export function getConversationBrainPower({
  checkpoint,
  spoke,
  testParts,
}: {
  checkpoint: { kind: CheckpointKind; passed: boolean } | null;
  spoke: boolean;
  testParts: number | null;
}): number {
  const practicePoints = spoke ? CALL_POINTS : 0;
  const points = testParts === null ? practicePoints : testParts * POINTS_PER_PART;
  return points + getOutcomeBonus({ ...EMPTY_OUTCOME, checkpoint });
}

const goalScenario = z.object({ objectives: z.array(z.unknown()) });

type SettledCall = {
  objectivesMet: readonly string[];
  scenario: unknown;
  spoke: boolean | null;
  spokenSeconds: number;
  unitEvidence: boolean | null;
};

/**
 * What a settled call earned. The release before open-topic calls leaves both outcomes null, so its
 * calls read with its own rule: spoken time or a goal for speaking, the pass mark of its goals for
 * the unit.
 */
export function readCallOutcome(call: SettledCall): { spoke: boolean; unitEvidence: boolean } {
  const goals = goalScenario.safeParse(call.scenario).data?.objectives.length ?? 0;
  const met = call.objectivesMet.length;

  return {
    spoke: call.spoke ?? (call.spokenSeconds > 0 || met > 0),
    unitEvidence: call.unitEvidence ?? (goals > 0 && met >= getPassMark(goals)),
  };
}
