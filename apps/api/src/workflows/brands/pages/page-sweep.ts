import { listOwedBrandPages } from "@zoonk/core/brands/pages/resume-page";
import { settle, settleEach } from "../../_shared/workflow-report";
import { sendOwedMailStep } from "../steps/setup-mail-steps";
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

export async function startOwedBrandPages() {
  await settleEach({ mails: sendOwedMailStep(), pages: startLostPages() });
}
