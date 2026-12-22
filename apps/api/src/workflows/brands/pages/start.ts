import { type PageJob } from "@zoonk/core/brands/pages/request-page";
import { startOnce } from "../../_shared/run-token";
import { brandPageWorkflow } from "./page-workflow";

export function startBrandPage(job: PageJob) {
  return startOnce(brandPageWorkflow, [job], `brand-page:${job.organizationId}:${job.language}`);
}
