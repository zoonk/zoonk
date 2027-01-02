import { keepNoticeSources } from "@zoonk/core/library/exams/keep-notice-sources";

export async function keepNoticeSourcesStep(input: Parameters<typeof keepNoticeSources>[0]) {
  "use step";
  return keepNoticeSources(input);
}
