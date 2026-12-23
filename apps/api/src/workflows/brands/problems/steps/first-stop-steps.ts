import {
  placeFirstStop,
  saveFirstStop,
  writeFirstStop,
} from "@zoonk/core/brands/problems/first-stop";
import { savePractice, writePractice } from "@zoonk/core/brands/problems/first-stop-practice";
import { findFirstStop, needsPractice } from "@zoonk/core/brands/problems/first-stop-target";
import { catchPlanConflict } from "../../../_shared/plan-conflict-outcome";
import { type PlanStepOutcome } from "../../../_shared/plan-conflict-retry";

export async function findFirstStopStep(input: Parameters<typeof findFirstStop>[0]) {
  "use step";
  return findFirstStop(input);
}

export async function writeFirstStopStep(input: Parameters<typeof writeFirstStop>[0]) {
  "use step";
  return writeFirstStop(input);
}

export async function saveFirstStopStep(input: Parameters<typeof saveFirstStop>[0]) {
  "use step";
  return saveFirstStop(input);
}

export async function placeFirstStopStep(
  input: Parameters<typeof placeFirstStop>[0],
): Promise<PlanStepOutcome<void>> {
  "use step";
  return catchPlanConflict(() => placeFirstStop(input));
}

export async function needsPracticeStep(goalId: string) {
  "use step";
  return needsPractice(goalId);
}

export async function writePracticeStep(input: Parameters<typeof writePractice>[0]) {
  "use step";
  return writePractice(input);
}

export async function savePracticeStep(input: Parameters<typeof savePractice>[0]) {
  "use step";
  await savePractice(input);
}
