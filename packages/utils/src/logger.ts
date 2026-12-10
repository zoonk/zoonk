import { isBlockedTestCall } from "./blocked-test-call";

export type FailureReport = {
  error?: unknown;
  key?: string;
  operation: string;
  tags?: Record<string, string>;
};

type FailureReporter = (report: FailureReport) => void;

declare global {
  /** On `globalThis`: a workflow step's bundle can hold its own copy of this module. */
  var zoonkFailureReporter: FailureReporter | undefined;
}

function isTestEnvironment(): boolean {
  return process.env.NODE_ENV === "test";
}

/** Each app's Sentry setup sends reports on; until one does, a report only reaches the console. */
export function registerFailureReporter(reporter: FailureReporter): void {
  globalThis.zoonkFailureReporter = reporter;
}

/**
 * A failure someone has to fix: a learner was refused or shown a failure, or work ended without
 * doing its job. Each report opens a Sentry issue per `operation` (fixed text, never values) and
 * `key` (a bounded name such as an action, route or workflow, given by the wrapper that owns it).
 * `tags` are opaque ids to search by, such as a workflow run's; `details` reach the server's logs
 * only, never Sentry. A recovered failure is a `logWarning`.
 */
export function reportFailure(
  operation: string,
  { details, error, key, tags }: Omit<FailureReport, "operation"> & { details?: unknown } = {},
): void {
  if (isTestEnvironment() || isBlockedTestCall(error)) {
    return;
  }

  const logged = [error, details].filter((value) => value !== undefined);

  // oxlint-disable-next-line no-console -- The shared logger: the one place app code writes to the console.
  console.error(key ? `${operation}: ${key}` : operation, ...logged);
  globalThis.zoonkFailureReporter?.({ error, key, operation, tags });
}

/** Something went wrong and the code recovered, such as a fallback that served the learner. */
export function logWarning(...args: unknown[]): void {
  if (!isTestEnvironment() && !args.some((arg) => isBlockedTestCall(arg))) {
    // oxlint-disable-next-line no-console -- The shared logger: the one place app code writes to the console.
    console.warn(...args);
  }
}

/**
 * @deprecated Being replaced by `reportFailure` and `logWarning`; removed once no caller is left.
 */
export function logError(...args: unknown[]): void {
  if (!isTestEnvironment() && !args.some((arg) => isBlockedTestCall(arg))) {
    // oxlint-disable-next-line no-console -- The shared logger: the one place app code writes to the console.
    console.error(...args);
  }
}

export function logInfo(...args: unknown[]): void {
  if (!isTestEnvironment()) {
    // oxlint-disable-next-line no-console -- The shared logger: the one place app code writes to the console.
    console.info(...args);
  }
}
