import { chunk } from "@zoonk/utils/chunk";
import { settle } from "../_shared/workflow-report";
import { listDueLawPagesStep, readLawPageStep } from "./steps/law-page-steps";

export const LAW_PAGES_TOKEN = "law-pages";

/** Several of them are one government's, whose site shouldn't hear from us more than this at once. */
const AT_ONCE = 4;

/** Reads again the official pages our courses stand on. What changed waits for staff, and changes nothing by itself. */
export async function lawPagesWorkflow(): Promise<void> {
  "use workflow";

  const urls = await listDueLawPagesStep();

  await chunk(urls, AT_ONCE).reduce<Promise<void>>(async (earlier, batch) => {
    await earlier;

    await settle(
      "lawPages",
      batch.map((url) => readLawPageStep(url)),
    );
  }, Promise.resolve());
}
