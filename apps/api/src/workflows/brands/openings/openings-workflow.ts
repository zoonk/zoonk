import { runUnderHold } from "@zoonk/ai/provenance/hold";
import {
  closeMissingOpenings,
  listDueJobsPages,
  readJobsPage,
} from "@zoonk/core/brands/openings/jobs-page";
import {
  holdPostingReading,
  listOwedPostings,
  readOwedPosting,
} from "@zoonk/core/brands/openings/owed-postings";
import { readPosting } from "@zoonk/core/brands/openings/read-posting";
import { collectCourseContentTags } from "@zoonk/core/cache/revalidate-course-content";
import { getWorkflowMetadata } from "workflow";
import { deliverCourseContent } from "../../_shared/course-content-notification";
import { startOnce, waitForRun } from "../../_shared/run-token";
import { settle } from "../../_shared/workflow-report";
import { settleHoldStep } from "../steps/hold-steps";

async function readJobsPageStep(organizationId: string) {
  "use step";
  return readJobsPage(organizationId);
}

async function readPostingStep(input: { organizationId: string; url: string }) {
  "use step";
  return collectCourseContentTags(() => readPosting(input));
}

async function listOwedPostingsStep(organizationId: string) {
  "use step";
  return listOwedPostings(organizationId);
}

async function holdPostingReadingStep(input: Parameters<typeof holdPostingReading>[0]) {
  "use step";
  return holdPostingReading(input);
}

async function readOwedPostingStep({
  holdId,
  ...input
}: {
  holdId: string;
  organizationId: string;
  sourceId: string;
}) {
  "use step";
  return collectCourseContentTags(() => runUnderHold(holdId, () => readOwedPosting(input)));
}

async function closeMissingOpeningsStep(input: { listed: string[]; organizationId: string }) {
  "use step";
  return collectCourseContentTags(() => closeMissingOpenings(input));
}

/** With no room on the company's bill it stays owed, and the next day's run asks again. */
async function readOwed({
  runId,
  ...input
}: {
  organizationId: string;
  runId: string;
  sourceId: string;
}) {
  const work = await holdPostingReadingStep({ ...input, runId });

  if (work.status !== "held") {
    return;
  }

  try {
    await deliverCourseContent(readOwedPostingStep({ ...input, holdId: work.holdId }));
  } finally {
    await settleHoldStep(work.holdId);
  }
}

/** False when the page couldn't be read as a list, so nothing says which jobs are still up. */
async function readListedPostings(organizationId: string): Promise<boolean> {
  const { due, listed } = await readJobsPageStep(organizationId);

  if (!listed) {
    return false;
  }

  await settle(
    "brandOpenings",
    due.map((url) => deliverCourseContent(readPostingStep({ organizationId, url }))),
  );

  await deliverCourseContent(closeMissingOpeningsStep({ listed, organizationId }));
  return true;
}

/** Makes a company's openings the same as its jobs page. A page that can't be read changes nothing. */
export async function openingsWorkflow(organizationId: string): Promise<void> {
  "use workflow";

  const { workflowRunId: runId } = getWorkflowMetadata();

  if (!(await readListedPostings(organizationId))) {
    return;
  }

  const owed = await listOwedPostingsStep(organizationId);

  await settle(
    "brandPostings",
    owed.map((sourceId) => readOwed({ organizationId, runId, sourceId })),
  );
}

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
