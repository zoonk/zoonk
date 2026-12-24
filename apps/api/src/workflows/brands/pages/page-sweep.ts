import { listOwedBrandPages } from "@zoonk/core/brands/pages/resume-page";
import { settle, settleEach } from "../../_shared/workflow-report";
import { startLostAcademies } from "../academy/start-academy";
import { sendWaitingMailStep } from "../steps/setup-mail-steps";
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

/** Pages whose writing was lost, ones still owed their courses, and ones their company left halfway. */
export async function startOwedBrandPages() {
  await settleEach({
    academies: startLostAcademies(),
    mails: sendWaitingMailStep(),
    pages: startLostPages(),
  });
}
