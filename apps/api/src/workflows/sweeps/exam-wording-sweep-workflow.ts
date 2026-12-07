import { finishExamWordingJob } from "@zoonk/core/staff/exam-wording-job";
import { startOnce } from "../_shared/run-token";
import { listOwedExamWordsStep } from "../research/steps/exam-words-steps";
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
}

async function finishExamWordingJobStep(jobId: string) {
  "use step";
  await finishExamWordingJob(jobId);
}
export async function examWordingSweepWorkflow(jobId: string) {
  "use workflow";
  await startOwedExamWords();
  await finishExamWordingJobStep(jobId);
}
