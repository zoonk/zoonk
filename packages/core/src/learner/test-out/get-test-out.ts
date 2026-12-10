import "server-only";
import { type TestOutResult, readOwnTestOut } from "./_utils/owned-test-out";
import { resumeCompletedTestOut } from "./finish-test-out";

/** Reopening a sitting after its last saved answer recovers the same result as Finish. */
export async function getTestOut(input: {
  goalId: string;
  testOutId: string;
}): Promise<TestOutResult> {
  const owned = await readOwnTestOut(input);

  if (owned.status !== "ready") {
    return owned;
  }

  const read = await owned.read();

  if (read.status === "ready") {
    const { answered, result, total } = read.testOut;

    if (!result && total > 0 && answered === total) {
      return resumeCompletedTestOut(input, owned);
    }
  }

  return read;
}
