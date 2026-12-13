import { getWorkflowMetadata } from "workflow";
import { parseWorkflowName } from "workflow/observability";

const NO_ANSWER = Promise.withResolvers<never>().promise;

/** A call's completion request waits for its review, so the review's model calls fail at once. */
const RUNS_A_REQUEST_WAITS_FOR = new Set(["conversationReviewWorkflow"]);

function readRunName(): string | null {
  try {
    const { workflowName } = getWorkflowMetadata();
    return parseWorkflowName(workflowName)?.shortName ?? workflowName;
    // oxlint-disable-next-line zoonk/no-silent-catch -- Workflow metadata throws outside a run, which is how a call made outside one is told apart.
  } catch {
    return null;
  }
}

function isHeld(): boolean {
  const runName = readRunName();
  return runName !== null && !RUNS_A_REQUEST_WAITS_FOR.has(runName);
}

/**
 * A model call inside a workflow run never answers, so the run stays in progress instead of failing
 * and retrying in the server log; a call anywhere else fails as `fail` does, as an outage would.
 */
export function holdInsideRuns(fail: typeof fetch): typeof fetch {
  return async (...args) => (isHeld() ? NO_ANSWER : fail(...args));
}
