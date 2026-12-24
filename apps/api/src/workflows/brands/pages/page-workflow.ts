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
  describeCompanyStep,
  findPageProductsStep,
  findProductsAgainStep,
  publishPageStep,
  publishTranslatedPageStep,
  readSiteAgainStep,
  saveFoundCompanyStep,
  searchPageStep,
  swapProductsStep,
  translatePageStep,
} from "./steps";

type Reading = Parameters<typeof findPageProductsStep>[0];

/** One page in one language, before its courses. */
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

/** Understands the company and stops, for whoever typed its website to check. */
async function findCompany(
  input: Parameters<typeof findProducts>[0] & { kind: string },
  searched: boolean,
): Promise<void> {
  const [company, found] = await Promise.all([
    describeCompanyStep(input),
    findProducts(input, searched),
  ]);

  const { kind } = input;

  if (await deliverCourseContent(saveFoundCompanyStep({ ...found, company, kind }))) {
    await deliverCourseContent(saveBrandLogoStep(input.organizationId));
  }
}

/** Whether a page is up now, or a company waits for its people to go on. Null when neither. */
async function readWebsite({ holdId, ...run }: Run): Promise<"company" | "page" | null> {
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

  const assessment = await deliverCourseContent(assessPageStep({ ...run, holdId, site }));

  if (!assessment) {
    return null;
  }

  const reading = { ...run, ...assessment, holdId, site };
  const searched = !start.site;

  if (start.stopsAtCompany) {
    await findCompany(reading, searched);
    return "company";
  }

  const page = { ...(await findProducts(reading, searched)), kind: assessment.kind };
  return (await deliverCourseContent(publishPageStep(page))) ? "page" : null;
}

/** A page that's up already gets one more language. Whether it did. */
async function addLanguage({ holdId, ...run }: Run): Promise<boolean> {
  const translated = await translatePageStep({ ...run, holdId });

  if (translated) {
    await deliverCourseContent(publishTranslatedPageStep({ ...run, translated }));
  }

  return translated !== null;
}

/** Whether a page is up, new or in one more language. */
async function makePage(run: Run): Promise<boolean> {
  const read = await readWebsite(run);
  return read === "page" || (read === null && (await addLanguage(run)));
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
    const isReady = job.again ? await remakePage(run) : await makePage(run);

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
