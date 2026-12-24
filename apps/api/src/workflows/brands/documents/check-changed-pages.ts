import { isUnusableOutput } from "@zoonk/ai/unusable-output";
import { type CheckedPage } from "@zoonk/core/brands/documents/propose-rewrites";
import { chunk } from "@zoonk/utils/chunk";
import pLimit, { type LimitFunction } from "p-limit";
import { rereadTeamCourses } from "../../teams/reread-team-courses";
import {
  findLessonsToRewriteStep,
  listChangedPagesStep,
  loadChangedPageStep,
  proposeDocumentRewritesStep,
  recordFailedPageCheckStep,
} from "./steps";

const PAGES_AT_ONCE = 5;
/** Of all pages together, since each holds its lessons' text while the model reads it. */
const CHECKS_AT_ONCE = 5;
/** What one call weighs well; a page more lessons read takes several. */
const LESSONS_PER_CHECK = 15;

/** Null when no lesson read the page, or the model can't judge it, which a later change tries again. */
async function checkPage({
  limitChecks,
  sourceId,
  workflowRunId,
}: {
  limitChecks: LimitFunction;
  sourceId: string;
  workflowRunId: string;
}): Promise<CheckedPage | null> {
  const changed = await loadChangedPageStep(sourceId);

  if (!changed) {
    return null;
  }

  const { lessonIds, ...page } = changed;
  const { contentHash, revision } = page;

  try {
    const found = await Promise.all(
      chunk(lessonIds, LESSONS_PER_CHECK).map((some) =>
        limitChecks(findLessonsToRewriteStep, { lessonIds: some, page, workflowRunId }),
      ),
    );

    return { contentHash, lessonIds, revision, rewrites: found.flat(), sourceId };
  } catch (error) {
    await recordFailedPageCheckStep({ revision, sourceId });

    if (!isUnusableOutput(error)) {
      throw error;
    }

    return null;
  }
}

/** Asks the company about the lessons that a document's changed pages made wrong, all together. */
export async function checkChangedPages({
  documentId,
  workflowRunId,
}: {
  documentId: string;
  workflowRunId: string;
}): Promise<void> {
  const sourceIds = await listChangedPagesStep(documentId);

  if (
    sourceIds.length === 0 ||
    (await rereadTeamCourses({ documentId, sourceIds, workflowRunId }))
  ) {
    return;
  }

  const limit = pLimit(PAGES_AT_ONCE);
  const limitChecks = pLimit(CHECKS_AT_ONCE);

  const checked = await Promise.all(
    sourceIds.map((sourceId) => limit(checkPage, { limitChecks, sourceId, workflowRunId })),
  );

  const pages = checked.filter((page) => page !== null);

  if (pages.length > 0) {
    await proposeDocumentRewritesStep({ documentId, pages });
  }
}
