import { flush } from "@sentry/nextjs";
import { reportFailure } from "@zoonk/utils/logger";
import { type RunFailedHookParams, registerLifecycleHooks } from "workflow/api";
import { parseWorkflowName } from "workflow/observability";
import { isExpectedRunFailure } from "./expected-run-failure";

const SENTRY_FLUSH_TIMEOUT_MS = 2000;

declare global {
  /** On `globalThis` so a reloaded module replaces its registration instead of adding a second one. */
  var zoonkFailedRunReports: (() => void) | undefined;
}

/** A run's invocation can end before Sentry sends what it queued. */
export async function flushReports(): Promise<void> {
  await flush(SENTRY_FLUSH_TIMEOUT_MS);
}

export function getWorkflowShortName(workflowName: string): string {
  return parseWorkflowName(workflowName)?.shortName ?? workflowName;
}

export async function reportWorkflowFailure({
  error,
  errorCode,
  runId,
  workflowName,
}: {
  error: unknown;
  errorCode?: string;
  runId: string;
  workflowName: string;
}): Promise<void> {
  reportFailure("Workflow run failed", {
    details: { errorCode, runId },
    error,
    key: workflowName,
    tags: { ...(errorCode && { "workflow.error_code": errorCode }), "workflow.run_id": runId },
  });

  await flushReports();
}

/** Next's `onRequestError` never sees a failed run: runs fail in the runtime's own invocations. */
async function reportFailedRun({ error, run, workflowName }: RunFailedHookParams): Promise<void> {
  if (isExpectedRunFailure(error.cause)) {
    return;
  }

  await reportWorkflowFailure({
    error: error.cause ?? error,
    errorCode: error.errorCode,
    runId: run.runId,
    workflowName: getWorkflowShortName(workflowName),
  });
}

export function registerFailedRunReports(): void {
  globalThis.zoonkFailedRunReports?.();
  globalThis.zoonkFailedRunReports = registerLifecycleHooks({ onRunFailed: reportFailedRun });
}
