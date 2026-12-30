import { start } from "workflow/api";
import { settle } from "../../_shared/workflow-report";
import { brandWordsWorkflow } from "./brand-words-workflow";
import { listBrandsOwedWordsStep } from "./steps";

/** Pages from before topics, and ones whose writing was lost or failed, some of them each day. */
export async function writeOwedBrandWords(): Promise<void> {
  const organizationIds = await listBrandsOwedWordsStep();

  await settle(
    "brandWords",
    organizationIds.map((organizationId) => start(brandWordsWorkflow, [organizationId])),
  );
}
