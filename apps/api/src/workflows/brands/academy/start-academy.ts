import { type OwedFollowUp } from "@zoonk/core/follow-ups/follow-up-contract";
import { start } from "workflow/api";
import { startOnce } from "../../_shared/run-token";
import { settle } from "../../_shared/workflow-report";
import { academyWorkflow } from "./academy-workflow";
import { listOwedAcademiesStep } from "./steps";

/** Each ask gets a run of its own, which waits its turn and reads what's owed when it comes. */
export function startOwedAcademy({
  id,
  input,
  revision,
}: Extract<OwedFollowUp, { kind: "writeAcademy" }>): Promise<string> {
  return startOnce(
    academyWorkflow,
    [input.organizationId],
    `brand-academy:${input.organizationId}:${id}:${revision}`,
  );
}

/** For a run that just put products on a page, with nobody who asked for it. */
export async function startAcademy(organizationId: string): Promise<void> {
  await start(academyWorkflow, [organizationId]);
}

/** Courses still owed after a day's lost starts and cut runs. */
export async function startLostAcademies(): Promise<void> {
  const organizationIds = await listOwedAcademiesStep();

  await settle(
    "brandAcademies",
    organizationIds.map((organizationId) => startAcademy(organizationId)),
  );
}
