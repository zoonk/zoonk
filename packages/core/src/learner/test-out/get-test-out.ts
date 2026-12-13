import "server-only";
import { readOwnTestOut } from "./_utils/owned-test-out";
import { type TestOutView } from "./_utils/test-out-view";

export type TestOutResult =
  | { status: "ready"; testOut: TestOutView }
  | { status: "notFound" | "unauthorized" };

/** Read-only: the sitting's questions and how many are answered, or its result once finished. */
export async function getTestOut(input: {
  goalId: string;
  testOutId: string;
}): Promise<TestOutResult> {
  const owned = await readOwnTestOut(input);
  return owned.status === "ready" ? owned.read() : owned;
}
