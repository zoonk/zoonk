import { type SourceChange } from "@zoonk/core/library/exams/check-freshness";
import { recordFailedSourceNotice } from "@zoonk/core/library/sources/source-change-notices";
import { recordSourceNotice } from "@zoonk/core/library/sources/write-source-notice";

export async function recordSourceNoticeStep(input: Parameters<typeof recordSourceNotice>[0]) {
  "use step";
  return recordSourceNotice(input);
}

export async function recordFailedSourceNoticeStep(change: SourceChange): Promise<void> {
  "use step";

  await recordFailedSourceNotice(change);
}
