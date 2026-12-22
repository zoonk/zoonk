import { listOwedBrandPages } from "@zoonk/core/brands/pages/resume-page";
import { settle } from "../../_shared/workflow-report";
import { startBrandPage } from "./start";

async function listOwedPagesStep() {
  "use step";
  return listOwedBrandPages();
}

export async function startOwedBrandPages() {
  const jobs = await listOwedPagesStep();

  await settle(
    "brandPages",
    jobs.map((job) => startBrandPage(job)),
  );
}
