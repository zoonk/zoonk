import { listOwedBrandPages } from "@zoonk/core/brands/pages/resume-page";
import { settle, settleEach } from "../../_shared/workflow-report";
import { startLostAcademies } from "../academy/start-academy";
import { startBrandPage } from "./start";

async function listOwedPagesStep() {
  "use step";
  return listOwedBrandPages();
}

async function startLostPages() {
  const jobs = await listOwedPagesStep();

  await settle(
    "brandPages",
    jobs.map((job) => startBrandPage(job)),
  );
}

/** Pages whose writing was lost, and pages that are up but still owed their courses. */
export async function startOwedBrandPages() {
  await settleEach({ academies: startLostAcademies(), pages: startLostPages() });
}
