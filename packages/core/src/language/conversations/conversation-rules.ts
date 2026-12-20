import { type CefrLevel } from "@zoonk/utils/cefr";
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
