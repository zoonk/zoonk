import { type TestOutScope } from "@zoonk/core/learner/test-out/test-out-contract";
import { type HelpLimit } from "@zoonk/learn/_components/help-limit-notice";
import { timedSlowDown } from "@zoonk/learn/_components/slow-down-end";
import { getString } from "@zoonk/utils/json";
import { postFromBrowser } from "../api/browser-api";
import { readRefusedLimit } from "../api/refused-limit";

export type TestOutOpening =
  | { generationId: string | null; status: "started"; testOutId: string }
  | { limit: HelpLimit; status: "refused" }
  | { status: "failed" | "nothingToSkip" };

/** The learner's tap: opens their test-out of this scope, with a run writing its questions when it needs one. */
export async function openTestOutFromBrowser({
  goalId,
  scope,
}: {
  goalId: string;
  scope: TestOutScope;
}): Promise<TestOutOpening> {
  const response = await postFromBrowser({
    body: scope,
    path: `/v1/goals/${encodeURIComponent(goalId)}/test-outs`,
  });

  // oxlint-disable-next-line zoonk/no-silent-catch -- The API always answers JSON, so only a connection cut mid-body lands here: a failed request the screen offers to retry.
  const answer: unknown = response ? await response.json().catch(() => null) : null;

  if (!response || answer === null) {
    return { status: "failed" };
  }

  const limit = readRefusedLimit({ body: answer, status: response.status });

  if (limit) {
    return { limit: timedSlowDown(limit), status: "refused" };
  }

  if (getString(answer, "status") === "nothingToSkip") {
    return { status: "nothingToSkip" };
  }

  const testOutId = response.ok ? getString(answer, "id") : null;

  return testOutId
    ? { generationId: getString(answer, "generationId"), status: "started", testOutId }
    : { status: "failed" };
}
