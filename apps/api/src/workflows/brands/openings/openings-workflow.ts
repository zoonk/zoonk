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
import { deliverCourseContent } from "../../_shared/course-content-notification";
import { startOnce } from "../../_shared/run-token";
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

async function holdPostingReadingStep(input: { organizationId: string; sourceId: string }) {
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
async function readOwed(input: { organizationId: string; sourceId: string }) {
  const work = await holdPostingReadingStep(input);

  if (work.status !== "held") {
    return;
  }

  try {
    await deliverCourseContent(readOwedPostingStep({ ...input, holdId: work.holdId }));
  } finally {
    await settleHoldStep(work.holdId);
  }
}

async function readListedPostings(organizationId: string): Promise<void> {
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

/** Makes a company's openings the same as its jobs page. A page that can't be read changes nothing. */
export async function openingsWorkflow(organizationId: string): Promise<void> {
  "use workflow";

  await readListedPostings(organizationId);
  const owed = await listOwedPostingsStep(organizationId);

  await settle(
    "brandPostings",
    owed.map((sourceId) => readOwed({ organizationId, sourceId })),
  );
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
