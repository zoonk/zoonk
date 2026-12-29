import { closePastOpenings, listDueJobs } from "@zoonk/core/brands/openings/jobs-page";
import { collectCourseContentTags } from "@zoonk/core/cache/revalidate-course-content";
import { deliverCourseContent } from "../../_shared/course-content-notification";
import { startOnce, waitForRun } from "../../_shared/run-token";
import { openingsWorkflow } from "./openings-workflow";

function startOpenings(organizationId: string) {
  return startOnce(openingsWorkflow, [organizationId], `brand-openings:${organizationId}`);
}

/** For a company that just said where its jobs are. One already being read is only waited for. */
export async function readOpenings(organizationId: string): Promise<void> {
  await waitForRun(await startOpenings(organizationId));
}

async function closePastOpeningsStep() {
  "use step";
  return collectCourseContentTags(closePastOpenings);
}

async function listDueJobsStep() {
  "use step";
  return listDueJobs();
}

export async function startDueOpenings(): Promise<void> {
  await deliverCourseContent(closePastOpeningsStep());
  const organizationIds = await listDueJobsStep();
  await Promise.all(organizationIds.map((organizationId) => startOpenings(organizationId)));
}
