import { runUnderHold } from "@zoonk/ai/provenance/hold";
import { closeMissingOpenings, readJobsPage } from "@zoonk/core/brands/openings/jobs-page";
import { listOwedMatches } from "@zoonk/core/brands/openings/match-lines";
import {
  countFailedReading,
  holdPostingWork,
  listOwedPostings,
  readOwedPosting,
} from "@zoonk/core/brands/openings/owed-postings";
import { readPosting } from "@zoonk/core/brands/openings/read-posting";
import {
  type OwedTranslation,
  countFailedTranslation,
  listOwedTranslations,
  translateOwedPosting,
} from "@zoonk/core/brands/openings/translate-postings";
import { collectCourseContentTags } from "@zoonk/core/cache/revalidate-course-content";
import { getWorkflowMetadata } from "workflow";
import { deliverCourseContent } from "../../_shared/course-content-notification";
import { settle } from "../../_shared/workflow-report";
import { settleHoldStep } from "../steps/hold-steps";
import { startOpeningSkills } from "./opening-skills-workflow";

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

async function holdPostingWorkStep(input: Parameters<typeof holdPostingWork>[0]) {
  "use step";
  return holdPostingWork(input);
}

async function listOwedTranslationsStep(organizationId: string) {
  "use step";
  return listOwedTranslations(organizationId);
}

async function translateOwedPostingStep({
  holdId,
  ...input
}: OwedTranslation & { holdId: string }) {
  "use step";
  return collectCourseContentTags(() => runUnderHold(holdId, () => translateOwedPosting(input)));
}

async function countFailedReadingStep(input: { organizationId: string; sourceId: string }) {
  "use step";
  return countFailedReading(input);
}

async function countFailedTranslationStep(input: OwedTranslation) {
  "use step";
  return countFailedTranslation(input);
}

async function listOwedMatchesStep(organizationId: string) {
  "use step";
  return listOwedMatches(organizationId);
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

/**
 * With no room on the company's bill it stays owed, and the next day's run asks again. So does work
 * that failed, a few times.
 */
async function payFor({
  onFailed,
  organizationId,
  run,
  runId,
  workId,
}: {
  onFailed: () => Promise<void>;
  organizationId: string;
  run: (holdId: string) => Promise<unknown>;
  runId: string;
  workId: string;
}) {
  const work = await holdPostingWorkStep({ organizationId, runId, workId });

  if (work.status !== "held") {
    return;
  }

  try {
    await run(work.holdId);
  } catch (error) {
    await onFailed();
    throw error;
  } finally {
    await settleHoldStep(work.holdId);
  }
}

/** A page that couldn't be read as a list says nothing about which jobs are still up. */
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

/**
 * Makes a company's openings the same as its jobs page, then does what its jobs still owe: their
 * lines read, written in the page's other languages and tied to what their lessons teach. A page that
 * can't be read changes nothing.
 */
export async function openingsWorkflow(organizationId: string): Promise<void> {
  "use workflow";

  const { workflowRunId: runId } = getWorkflowMetadata();
  const paid = { organizationId, runId };
  await readListedPostings(organizationId);

  const postings = await listOwedPostingsStep(organizationId);

  await settle(
    "brandPostings",
    postings.map((sourceId) =>
      payFor({
        ...paid,
        onFailed: () => countFailedReadingStep({ organizationId, sourceId }),
        run: (holdId) =>
          deliverCourseContent(readOwedPostingStep({ holdId, organizationId, sourceId })),
        workId: sourceId,
      }),
    ),
  );

  const translations = await listOwedTranslationsStep(organizationId);

  await settle(
    "brandPostingTranslations",
    translations.map((translation) =>
      payFor({
        ...paid,
        onFailed: () => countFailedTranslationStep(translation),
        run: (holdId) => deliverCourseContent(translateOwedPostingStep({ ...translation, holdId })),
        workId: `${translation.openingId}:${translation.language}`,
      }),
    ),
  );

  const matches = await listOwedMatchesStep(organizationId);

  await settle(
    "brandPostingSkills",
    matches.map((match) => startOpeningSkills(match)),
  );
}
