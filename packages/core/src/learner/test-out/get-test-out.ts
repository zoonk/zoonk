import "server-only";
import { readOwnTestOut } from "./_utils/owned-test-out";
import { type TestOutView } from "./_utils/test-out-view";
import { resumeCompletedTestOut } from "./finish-test-out";

export type TestOutResult =
  | { status: "ready"; testOut: TestOutView }
  | { status: "notFound" | "unauthorized" };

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
