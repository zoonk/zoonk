import { type PageJob } from "@zoonk/core/brands/pages/request-page";
import { getWorkflowMetadata } from "workflow";
import { deliverCourseContent } from "../../_shared/course-content-notification";
import { settleEach } from "../../_shared/workflow-report";
import { holdCompanyWorkStep, settleHoldStep } from "../steps/hold-steps";
import {
  assessPageStep,
  beginPageStep,
  checkPieceStep,
  closePageStep,
  publishWordsStep,
  saveIdentityStep,
  searchPageStep,
  writePageStep,
  writePieceStep,
} from "./steps";

const COMPANY_CONTEXT = 3000;
type Reading = Parameters<typeof writePageStep>[0];

/** One page in one language, with its interactive piece. */
const PAGE_MICROS = 60_000;

async function finishPiece(input: Reading, pageId: string) {
  const explorer = await writePieceStep(input);

  if (explorer) {
    await deliverCourseContent(
      checkPieceStep({
        company: input.site.pages.slice(0, COMPANY_CONTEXT),
        explorer,
        holdId: input.holdId,
        organizationId: input.organizationId,
        pageId,
        runId: input.runId,
      }),
    );
  }
}

async function writeWords(input: Reading, translation: boolean, searched: boolean) {
  const assessment = translation
    ? { kind: "translation", language: input.language }
    : await deliverCourseContent(assessPageStep(input));

  if (!assessment) {
    return null;
  }

  const reading = { ...input, ...assessment };
  const written = await writePageStep(reading);
  const isBare = written.page.products.length === 0 || written.page.problems.length === 0;

  if (isBare && !translation && !searched) {
    const more = await searchPageStep({
      domain: input.site.domain,
      holdId: input.holdId,
      runId: input.runId,
    });

    if (more) {
      const pages = [input.site.pages, more.pages].join("\n");
      return writeWords({ ...reading, site: { ...input.site, pages } }, false, true);
    }
  }

  const pageId = await deliverCourseContent(
    publishWordsStep({ ...reading, ...written, translation }),
  );

  return pageId ? { pageId, reading } : null;
}

/** The page's id once its words are up; null when it closed without any. */
async function makePage({ holdId, ...run }: PageJob & { holdId: string | null; runId: string }) {
  const start = await deliverCourseContent(beginPageStep(run));

  if (!start) {
    return null;
  }

  const site =
    start.site ?? (await searchPageStep({ domain: start.domain, holdId, runId: run.runId }));

  if (!site) {
    await deliverCourseContent(closePageStep({ ...run, state: "unreadable" }));
    return null;
  }

  const words = await writeWords({ ...run, holdId, site }, start.translation, !start.site);
  return words && { ...words, translation: start.translation };
}

export async function brandPageWorkflow(job: PageJob) {
  "use workflow";
  const { workflowRunId: runId } = getWorkflowMetadata();

  const holdId = await holdCompanyWorkStep({
    costMicros: PAGE_MICROS,
    id: `page:${runId}`,
    organizationId: job.organizationId,
  });

  const run = { ...job, runId };

  try {
    const made = await makePage({ ...run, holdId });

    if (made) {
      const { pageId, reading, translation } = made;

      await settleEach({
        identity: translation ? null : deliverCourseContent(saveIdentityStep(reading)),
        piece: finishPiece(reading, pageId),
      });
    }
  } catch (error) {
    await deliverCourseContent(closePageStep({ ...run, state: "unreadable" }));
    throw error;
  } finally {
    if (holdId) {
      await settleHoldStep(holdId);
    }
  }
}
