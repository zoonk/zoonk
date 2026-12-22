import {
  closeMissingOpenings,
  listDueJobsPages,
  readJobsPage,
} from "@zoonk/core/brands/openings/jobs-page";
import { readPosting } from "@zoonk/core/brands/openings/read-posting";
import { collectCourseContentTags } from "@zoonk/core/cache/revalidate-course-content";
import { deliverCourseContent } from "../../_shared/course-content-notification";
import { startOnce } from "../../_shared/run-token";
import { settle } from "../../_shared/workflow-report";

async function readJobsPageStep(organizationId: string) {
  "use step";
  return readJobsPage(organizationId);
}

async function readPostingStep(input: { organizationId: string; url: string }) {
  "use step";
  return collectCourseContentTags(() => readPosting(input));
}

async function closeMissingOpeningsStep(input: { listed: string[]; organizationId: string }) {
  "use step";
  return collectCourseContentTags(() => closeMissingOpenings(input));
}

/** Makes a company's openings the same as its jobs page. A page that can't be read changes nothing. */
export async function openingsWorkflow(organizationId: string): Promise<void> {
  "use workflow";

  const { due, listed } = await readJobsPageStep(organizationId);

  if (!listed) {
    return;
  }

  await settle(
    "brandOpenings",
    due.map((url) => deliverCourseContent(readPostingStep({ organizationId, url }))),
  );

  await deliverCourseContent(closeMissingOpeningsStep({ listed, organizationId }));
}

export function startOpenings(organizationId: string) {
  return startOnce(openingsWorkflow, [organizationId], `brand-openings:${organizationId}`);
}

async function listDueJobsPagesStep() {
  "use step";
  return listDueJobsPages();
}

export async function startDueOpenings(): Promise<void> {
  const organizationIds = await listDueJobsPagesStep();
  await Promise.all(organizationIds.map((organizationId) => startOpenings(organizationId)));
}
