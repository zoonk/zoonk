import { type StatuteDrill } from "@zoonk/ai/tasks/items/statute-drills";
import {
  type StatuteDrillTarget,
  checkStatuteDrillKeys,
  draftStatuteDrills,
  loadStatuteDrillTargets,
  writeStatuteDrills,
} from "@zoonk/core/exams/statutes/statute-drill-targets";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "@zoonk/core/library/generation/content-analytics";
import { type KeyCheckedItem } from "@zoonk/core/library/items/check-item-keys";
import { EVERYONE } from "@zoonk/core/library/private-to";

type LawDrillsWrite = {
  analytics?: ContentAnalytics;
  target: StatuteDrillTarget;
  workflowRunId: string;
};

type WrittenDrills = Awaited<ReturnType<typeof draftStatuteDrills>>;

function toDrillAnalytics({ analytics, workflowRunId }: LawDrillsWrite) {
  return toContentAnalytics({ analytics, scope: EVERYONE, workflowRunId });
}

export async function loadStatuteDrillTargetsStep(goalId: string): Promise<StatuteDrillTarget[]> {
  "use step";

  return loadStatuteDrillTargets(goalId);
}

async function writeLawDrillsStep(
  input: LawDrillsWrite,
): Promise<{ drills: StatuteDrill[]; provenance: WrittenDrills["provenance"] }> {
  "use step";
  return draftStatuteDrills({ analytics: toDrillAnalytics(input), target: input.target });
}

async function checkLawDrillsStep({
  drills,
  ...input
}: LawDrillsWrite & { drills: StatuteDrill[] }): Promise<KeyCheckedItem<StatuteDrill>[]> {
  "use step";

  return checkStatuteDrillKeys({
    analytics: toDrillAnalytics(input),
    drills,
    target: input.target,
  });
}

async function storeLawDrillsStep({
  drills,
  provenance,
  target,
}: LawDrillsWrite & {
  drills: KeyCheckedItem<StatuteDrill>[];
  provenance: WrittenDrills["provenance"];
}): Promise<number> {
  "use step";

  return writeStatuteDrills({ drills, provenance, target });
}

export async function prepareLawDrills(input: LawDrillsWrite): Promise<number> {
  const { drills, provenance } = await writeLawDrillsStep(input);
  const kept = await checkLawDrillsStep({ ...input, drills });

  return storeLawDrillsStep({ ...input, drills: kept, provenance });
}
