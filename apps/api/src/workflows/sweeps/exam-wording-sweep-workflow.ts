import { startOnce } from "../_shared/run-token";
import {
  listOwedExamWordsStep,
  oweStoredExamPlacementsStep,
} from "../research/steps/exam-words-steps";
import { wordExamWorkflow } from "../research/word-exam-workflow";

export async function startOwedExamWords(): Promise<void> {
  let after: string | null = null;

  do {
    // oxlint-disable-next-line no-await-in-loop -- Each page starts after the previous exam.
    const pairs = await listOwedExamWordsStep(after);
    // oxlint-disable-next-line no-await-in-loop -- Each language has its own run, so a collision cannot hold the scan.
    await Promise.all(
      pairs.map((pair) =>
        startOnce(wordExamWorkflow, [pair], `exam-words:${pair.examBlueprintId}:${pair.language}`),
      ),
    );

    after = pairs.at(-1)?.examBlueprintId ?? null;
  } while (after);

  do {
    // oxlint-disable-next-line no-await-in-loop -- Each page starts after its last plan.
    after = await oweStoredExamPlacementsStep(after);
  } while (after);
}

export async function examWordingSweepWorkflow() {
  "use workflow";
  await startOwedExamWords();
}
