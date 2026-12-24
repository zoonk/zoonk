import { type PageJob } from "@zoonk/core/brands/pages/request-page";
import { getWorkflowMetadata } from "workflow";
import { deliverCourseContent } from "../../_shared/course-content-notification";
import { settleEach } from "../../_shared/workflow-report";
import { holdPageWorkStep, settleHoldStep } from "../steps/hold-steps";
import { saveBrandLogoStep } from "../steps/logo-steps";
import {
  assessPageStep,
  beginPageStep,
  checkPieceStep,
  closePageStep,
  describeCompanyStep,
  findCompanyProductsStep,
  publishWordsStep,
  saveFoundCompanyStep,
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

/**
 * Understands the company and stops, for whoever typed its website to check. A site that names
 * nothing it sells is looked up once. Nobody pays for the page yet, so there's no hold.
 */
async function findCompany(input: Reading, searched: boolean): Promise<void> {
  const { holdId, ...reading } = input;
  const assessment = await deliverCourseContent(assessPageStep(input));

  if (!assessment) {
    return;
  }

  const found = { ...reading, ...assessment };

  const [company, offered] = await Promise.all([
    describeCompanyStep(found),
    findCompanyProductsStep(found),
  ]);

  if (offered.products.length === 0 && !searched) {
    const { domain, pages } = input.site;
    const more = await searchPageStep({ domain, holdId, runId: input.runId });

    if (more) {
      const site = { ...input.site, pages: [pages, more.pages].join("\n") };
      return findCompany({ ...input, site }, true);
    }
  }

  if (await deliverCourseContent(saveFoundCompanyStep({ ...found, ...offered, company }))) {
    await deliverCourseContent(saveBrandLogoStep(input.organizationId));
  }
}

/** The page's id once its words are up; null when it closed without any, or stops at the company. */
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

  if (start.stopsAtCompany) {
    await findCompany({ ...run, holdId, site }, !start.site);
    return null;
  }

  return writeWords({ ...run, holdId, site }, start.translation, !start.site);
}

export async function brandPageWorkflow(job: PageJob) {
  "use workflow";
  const { workflowRunId: runId } = getWorkflowMetadata();

  const holdId = await holdPageWorkStep({
    costMicros: PAGE_MICROS,
    id: `page:${runId}`,
    organizationId: job.organizationId,
  });

  const run = { ...job, runId };

  try {
    const made = await makePage({ ...run, holdId });

    if (made) {
      const { pageId, reading } = made;

      await settleEach({
        logo: deliverCourseContent(saveBrandLogoStep(job.organizationId)),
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
