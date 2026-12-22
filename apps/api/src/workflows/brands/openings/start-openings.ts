import { listDueJobsPages } from "@zoonk/core/brands/openings/jobs-page";
import { startOnce, waitForRun } from "../../_shared/run-token";
import { openingsWorkflow } from "./openings-workflow";

function startOpenings(organizationId: string) {
  return startOnce(openingsWorkflow, [organizationId], `brand-openings:${organizationId}`);
}

/** For a company that just said where its jobs are. One already being read is only waited for. */
export async function readOpenings(organizationId: string): Promise<void> {
  await waitForRun(await startOpenings(organizationId));
}

async function listDueJobsPagesStep() {
  "use step";
  return listDueJobsPages();
}

export async function startDueOpenings(): Promise<void> {
  const organizationIds = await listDueJobsPagesStep();
  await Promise.all(organizationIds.map((organizationId) => startOpenings(organizationId)));
}
