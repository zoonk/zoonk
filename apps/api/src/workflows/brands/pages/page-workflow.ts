import { type PageJob } from "@zoonk/core/brands/pages/request-page";
import { getWorkflowMetadata } from "workflow";
import { deliverCourseContent } from "../../_shared/course-content-notification";
import { settleEach } from "../../_shared/workflow-report";
import { startAcademy } from "../academy/start-academy";
import { holdPageWorkStep, settleHoldStep } from "../steps/hold-steps";
import { saveBrandLogoStep } from "../steps/logo-steps";
import {
  assessPageStep,
  beginPageStep,
  closePageStep,
  findPageProductsStep,
  findProductsAgainStep,
  publishPageStep,
  publishTranslatedPageStep,
  readSiteAgainStep,
  searchPageStep,
  swapProductsStep,
  translatePageStep,
} from "./steps";

type Reading = Parameters<typeof findPageProductsStep>[0];

/** One page in one language, before its courses. */
const PAGE_MICROS = 30_000;

/** Whether the page is up. A site that names no product is looked for once more through search. */
async function readProducts(input: Reading, searched: boolean): Promise<boolean> {
  const assessment = await deliverCourseContent(assessPageStep(input));

  if (!assessment) {
    return false;
  }

  const reading = { ...input, ...assessment };
  const found = await findPageProductsStep(reading);

  if (found.products.length === 0 && !searched) {
    const more = await searchPageStep({
      domain: input.site.domain,
      holdId: input.holdId,
      runId: input.runId,
    });

    if (more) {
      const pages = [input.site.pages, more.pages].join("\n");
      return readProducts({ ...reading, site: { ...input.site, pages } }, true);
    }
  }

  return deliverCourseContent(publishPageStep({ ...reading, ...found }));
}

type Run = PageJob & { holdId: string | null; runId: string };

async function makePage({ holdId, ...run }: Run): Promise<boolean> {
  const start = await deliverCourseContent(beginPageStep(run));

  if (!start) {
    return false;
  }

  const site =
    start.site ?? (await searchPageStep({ domain: start.domain, holdId, runId: run.runId }));

  if (!site) {
    await deliverCourseContent(closePageStep({ ...run, state: "unreadable" }));
    return false;
  }

  return readProducts({ ...run, holdId, site }, !start.site);
}

/** A page that's up already gets one more language. Whether it did. */
async function addLanguage({ holdId, ...run }: Run): Promise<boolean> {
  const translated = await translatePageStep({ ...run, holdId });

  if (translated) {
    await deliverCourseContent(publishTranslatedPageStep({ ...run, translated }));
  }

  return translated !== null;
}

/** A page that's up keeps what it has until its products are found again. Whether they were. */
async function remakePage({ holdId, language, organizationId, runId }: Run): Promise<boolean> {
  const run = { organizationId, runId };
  const site = await readSiteAgainStep({ ...run, holdId });
  const found = site && (await findProductsAgainStep({ ...run, holdId, site }));
  return found !== null && deliverCourseContent(swapProductsStep({ ...run, found, language }));
}

export async function brandPageWorkflow(job: PageJob) {
  "use workflow";
  const { workflowRunId: runId } = getWorkflowMetadata();

  const holdId = await holdPageWorkStep({
    costMicros: PAGE_MICROS,
    id: `page:${runId}`,
    organizationId: job.organizationId,
  });

  const run = { ...job, holdId, runId };

  try {
    const isReady = job.again
      ? await remakePage(run)
      : (await makePage(run)) || (await addLanguage(run));

    if (isReady) {
      await settleEach({
        academy: startAcademy(job.organizationId),
        logo: deliverCourseContent(saveBrandLogoStep(job.organizationId)),
      });
    }
  } catch (error) {
    await deliverCourseContent(closePageStep({ ...job, runId, state: "unreadable" }));
    throw error;
  } finally {
    if (holdId) {
      await settleHoldStep(holdId);
    }
  }
}
