import { startOnce } from "../_shared/run-token";
import { listNoticeRepairBlueprintsStep } from "../goals/steps/notice-steps";
import {
  examNoticePlansWorkflow,
  getExamNoticePlansToken,
} from "../research/exam-notice-plans-workflow";

/** A notice's reading repairs its plans as it lands; this catches the ones that repair missed. */
export async function startExamNoticeRepairs(): Promise<void> {
  let after: string | null = null;

  do {
    // oxlint-disable-next-line no-await-in-loop -- Each page starts after the last blueprint.
    const ids = await listNoticeRepairBlueprintsStep(after);

    // oxlint-disable-next-line no-await-in-loop -- Start the page before loading more work.
    await Promise.all(
      ids.map((examBlueprintId) =>
        startOnce(
          examNoticePlansWorkflow,
          [{ examBlueprintId }],
          getExamNoticePlansToken(examBlueprintId),
        ),
      ),
    );

    after = ids.at(-1) ?? null;
  } while (after);
}
