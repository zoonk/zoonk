import { startLevelTestBank } from "@/lib/level-test-bank";
import { type LevelTestRun } from "@zoonk/core/schools/content/writing-run";
import { waitForRun } from "../_shared/run-token";
import { endWritingStep } from "./steps/content-steps";

/** The app's own writer, one run for each pair whoever asks. One that fails is started again with this run. */
export async function writeLevelTest({ pair, schoolId, writingId }: LevelTestRun) {
  const { generationId } = await startLevelTestBank({
    analytics: { schoolId, writingId },
    pair,
    wait: "soon",
  });

  if (!(await waitForRun(generationId))) {
    throw new Error("The questions of a level check weren't written");
  }

  await endWritingStep({ ids: [writingId], state: "written" });
}
