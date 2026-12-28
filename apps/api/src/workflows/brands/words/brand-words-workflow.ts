import { type OwedProduct } from "@zoonk/core/brands/words/owed-words";
import { getWorkflowMetadata } from "workflow";
import { deliverCourseContent } from "../../_shared/course-content-notification";
import { waitForRunToken } from "../../_shared/run-token";
import { settle, settleEach } from "../../_shared/workflow-report";
import {
  describeProductWordsStep,
  findBrandLinksStep,
  findProductWorkStep,
  giveUpOnLinksStep,
  organizeTopicsStep,
  settleProductStep,
  takeProductsStep,
  takeTopicWorkStep,
  translateProductWordsStep,
} from "./steps";

type Run = { organizationId: string; runId: string };

async function findLinks(organizationId: string): Promise<void> {
  try {
    await deliverCourseContent(findBrandLinksStep(organizationId));
    // oxlint-disable-next-line zoonk/no-silent-catch -- A website that doesn't answer has no accounts to show, and nothing of ours to fix.
  } catch {
    await giveUpOnLinksStep(organizationId);
  }
}

async function writeProduct({ owedAt, productId, runId }: OwedProduct & { runId: string }) {
  const work = await findProductWorkStep(productId);

  if (work?.kind === "describe") {
    await deliverCourseContent(describeProductWordsStep({ productId, runId }));
  }

  if (work?.kind === "translate") {
    await Promise.all(
      work.languages.map((language) =>
        deliverCourseContent(
          translateProductWordsStep({ from: work.from, language, productId, runId }),
        ),
      ),
    );
  }

  await settleProductStep({ owedAt, productId });
}

/** A product's uses say which topics teach them, so its courses go on topics first. */
async function writeWords({ organizationId, runId }: Run): Promise<void> {
  const owedAt = await takeTopicWorkStep(organizationId);

  if (owedAt) {
    await settle("brandTopics", [
      deliverCourseContent(organizeTopicsStep({ organizationId, owedAt, runId })),
    ]);
  }

  const products = await takeProductsStep(organizationId);

  await settleEach(
    Object.fromEntries(
      products.map((product) => [product.productId, writeProduct({ ...product, runId })]),
    ),
  );
}

/**
 * Writes what a brand's page says for its customers: the topics its courses are on, what each product
 * is and what people do with it, and its links. Zoonk pays for it, as for making the page. Runs for
 * one brand take turns, so a later one finds what the first already wrote.
 */
export async function brandWordsWorkflow(organizationId: string): Promise<void> {
  "use workflow";

  const { workflowRunId: runId } = getWorkflowMetadata();
  await waitForRunToken(`brand-words:${organizationId}`);

  await settleEach({
    links: findLinks(organizationId),
    words: writeWords({ organizationId, runId }),
  });
}
