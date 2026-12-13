import { reportFailure } from "@zoonk/utils/logger";
import { getWorkflowMetadata } from "workflow";
import { flushReports, getWorkflowShortName } from "./report-failed-runs";

type BranchFailure = { error: unknown; name: string };

/**
 * A workflow body runs in the SDK's VM, where no reporter is registered, so it reports through this
 * step. Pass `operation` as a string literal, as `reportFailure` asks: it is the Sentry issue's title.
 */
export async function reportFromWorkflow(
  operation: string,
  {
    details,
    error,
    tags,
  }: { details?: unknown; error?: unknown; tags?: Record<string, string> } = {},
): Promise<void> {
  "use step";

  const { workflowName, workflowRunId } = getWorkflowMetadata();

  // oxlint-disable-next-line zoonk/static-failure-operation -- Each caller passes a literal; this step only carries it out of the workflow's VM.
  reportFailure(operation, {
    details,
    error,
    key: getWorkflowShortName(workflowName),
    tags: { ...tags, "workflow.run_id": workflowRunId },
  });

  await flushReports();
}

async function reportBranchFailures(failures: BranchFailure[]): Promise<void> {
  "use step";

  const { workflowName, workflowRunId } = getWorkflowMetadata();

  const tags = {
    "workflow.name": getWorkflowShortName(workflowName),
    "workflow.run_id": workflowRunId,
  };

  for (const { error, name } of failures) {
    reportFailure("Workflow branch failed", { error, key: name, tags });
  }

  await flushReports();
}

async function reportRejected(
  results: readonly PromiseSettledResult<unknown>[],
  nameOf: (index: number) => string,
): Promise<void> {
  const failures = results.flatMap((result, index) => {
    if (result.status === "fulfilled") {
      return [];
    }

    const error: unknown = result.reason;
    return [{ error, name: nameOf(index) }];
  });

  if (failures.length > 0) {
    await reportBranchFailures(failures);
  }
}

/**
 * Waits for every branch, so one failure never cuts the others short, then reports each rejected
 * branch under `name`, a fixed name for this group of branches. Results keep the branches' order.
 */
export async function settle<const Branches extends readonly unknown[]>(
  name: string,
  branches: Branches,
) {
  // oxlint-disable-next-line zoonk/no-silent-catch -- The shared settle: every rejected branch is reported below.
  const results = await Promise.allSettled(branches);
  await reportRejected(results, () => name);

  return results;
}

/** `settle` for branches of different kinds: each is reported under its own key. */
export async function settleEach<Branches extends Record<string, unknown>>(
  branches: Branches,
): Promise<{ [Name in keyof Branches]?: Awaited<Branches[Name]> }> {
  const names = Object.keys(branches);
  // oxlint-disable-next-line zoonk/no-silent-catch -- The shared settle: every rejected branch is reported below.
  const results = await Promise.allSettled(Object.values(branches));
  await reportRejected(results, (index) => names[index] ?? "");

  const fulfilled = Object.fromEntries(
    results.flatMap((result, index): [string, unknown][] =>
      result.status === "fulfilled" ? [[names[index] ?? "", result.value]] : [],
    ),
  );

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Object.fromEntries drops the keys' types: each value is the fulfilled value of the branch under its key.
  return fulfilled as { [Name in keyof Branches]?: Awaited<Branches[Name]> };
}
