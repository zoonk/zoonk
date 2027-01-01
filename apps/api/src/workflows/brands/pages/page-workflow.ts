import { type PageJob } from "@zoonk/core/brands/pages/request-page";
import { getWorkflowMetadata } from "workflow";
import { deliverCourseContent } from "../../_shared/course-content-notification";
import { settleEach } from "../../_shared/workflow-report";
import { holdPageWorkStep, settleHoldStep } from "../steps/hold-steps";
import { saveBrandLogoStep, saveWebsiteLookStep } from "../steps/logo-steps";
import { findProductPicturesStep } from "../steps/website-steps";
import {
  assessPageStep,
  beginPageStep,
  closePageStep,
  describeCompanyStep,
  findPageProductsStep,
  findProductsAgainStep,
  publishTranslatedPageStep,
  readSiteAgainStep,
  saveFoundCompanyStep,
  searchPageStep,
  swapProductsStep,
  translatePageStep,
} from "./steps";

type Reading = Parameters<typeof findPageProductsStep>[0];

/** One page in one language. */
const PAGE_MICROS = 30_000;

type Run = PageJob & { holdId: string | null; runId: string };

/** What the website offers. One that names no product is searched for once more. */
async function findProducts(input: Reading, searched: boolean) {
  const found = await findPageProductsStep(input);

  if (found.products.length > 0 || searched) {
    return { ...input, ...found };
  }

  const { holdId, runId, site } = input;
  const more = await searchPageStep({ domain: site.domain, holdId, runId });

  const reading = more
    ? { ...input, site: { ...site, pages: [site.pages, more.pages].join("\n") } }
    : input;

  return { ...reading, ...(more ? await findPageProductsStep(reading) : found) };
}

async function readWebsite({ holdId, ...run }: Run): Promise<boolean> {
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

  const assessment = await deliverCourseContent(assessPageStep({ ...run, holdId, site }));

  if (!assessment) {
    return false;
  }

  const reading = { ...run, ...assessment, holdId, site };

  // It's there by the time someone checks the page, which never waits for it.
  const look = settleEach({ look: deliverCourseContent(saveWebsiteLookStep(run.organizationId)) });

  const [company, found] = await Promise.all([
    describeCompanyStep(reading),
    findProducts(reading, !start.site),
  ]);

  const isSaved = await deliverCourseContent(
    saveFoundCompanyStep({ ...found, company, kind: assessment.kind }),
  );

  await look;
  return isSaved;
}

/** A page that's up already gets one more language. */
async function addLanguage({ holdId, ...run }: Run): Promise<void> {
  const translated = await translatePageStep({ ...run, holdId });

  if (translated) {
    await deliverCourseContent(publishTranslatedPageStep({ ...run, translated }));
  }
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
    const isRead = job.again ? await remakePage(run) : await readWebsite(run);

    if (isRead) {
      await settleEach({
        logo: deliverCourseContent(saveBrandLogoStep(job.organizationId)),
        pictures: deliverCourseContent(findProductPicturesStep(job.organizationId)),
      });
    } else if (!job.again) {
      await addLanguage(run);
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
