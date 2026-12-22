import { type PageJob } from "@zoonk/core/brands/pages/request-page";
import { getWorkflowMetadata } from "workflow";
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
    await checkPieceStep({
      company: input.site.pages.slice(0, COMPANY_CONTEXT),
      explorer,
      holdId: input.holdId,
      organizationId: input.organizationId,
      pageId,
    });
  }
}

async function makePage(input: Reading, translation: boolean, searched: boolean): Promise<void> {
  const assessment = translation
    ? { kind: "translation", language: input.language }
    : await assessPageStep(input);

  if (!assessment) {
    return;
  }

  const reading = { ...input, ...assessment };
  const written = await writePageStep(reading);

  if (
    !translation &&
    !searched &&
    (written.page.products.length === 0 || written.page.problems.length === 0)
  ) {
    const more = await searchPageStep({
      domain: input.site.domain,
      holdId: input.holdId,
      runId: input.runId,
    });

    if (more) {
      return makePage(
        { ...reading, site: { ...input.site, pages: [input.site.pages, more.pages].join("\n") } },
        false,
        true,
      );
    }
  }

  const pageId = await publishWordsStep({ ...reading, ...written, translation });

  if (!pageId) {
    return;
  }

  await Promise.all([finishPiece(reading, pageId), translation ? null : saveIdentityStep(reading)]);
}

export async function brandPageWorkflow(job: PageJob) {
  "use workflow";
  const { workflowRunId: runId } = getWorkflowMetadata();

  const holdId = await holdCompanyWorkStep({
    costMicros: PAGE_MICROS,
    id: `page:${runId}`,
    organizationId: job.organizationId,
  });

  const run = { ...job, holdId, runId };

  try {
    const start = await beginPageStep(run);

    if (!start) {
      return;
    }

    const site = start.site ?? (await searchPageStep({ domain: start.domain, holdId, runId }));

    if (!site) {
      await closePageStep({ ...run, state: "unreadable" });
      return;
    }

    await makePage({ ...run, site }, start.translation, !start.site);
  } catch (error) {
    await closePageStep({ ...run, state: "unreadable" });
    throw error;
  } finally {
    if (holdId) {
      await settleHoldStep(holdId);
    }
  }
}
