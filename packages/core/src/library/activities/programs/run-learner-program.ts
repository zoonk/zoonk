import "server-only";
import { randomUUID } from "node:crypto";
import { type CodeRun, type TransactionClient, db, eq, foundRow, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { revalidateCacheTags } from "../../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../../../cache/tags";
import { claimUsageInTransaction } from "../../../entitlements/_utils/claim-usage-in-transaction";
import {
  type EntitlementViewer,
  getEntitlementViewer,
} from "../../../entitlements/_utils/entitlement-viewer";
import { refundUsageInTransaction } from "../../../entitlements/_utils/refund-usage-in-transaction";
import { lockUsageForViewer } from "../../../entitlements/_utils/usage-lock";
import { type UsageDecision } from "../../../entitlements/contract";
import { executeSandboxProgram, sandboxRunError } from "./execute-sandbox-program";
import { SANDBOX_LANGUAGE_IDS } from "./program-languages";
import {
  type CodeRunInput,
  type CodeRunPhase,
  type CodeRunResult,
  sandboxLanguageSchema,
} from "./sandbox-contract";
import { type ProgramSandbox, sandboxDriver } from "./sandbox-driver";
import {
  SANDBOX_FORK_MS,
  SANDBOX_IDLE_MS,
  runBudgetMs,
  sandboxCostMicros,
} from "./sandbox-languages";

type RunAdmission =
  | { status: "alreadyRunning" }
  | Exclude<UsageDecision, { status: "allowed" }>
  | { status: "replay"; result: CodeRunResult }
  | { status: "start"; run: (onPhase: (phase: CodeRunPhase) => void) => Promise<CodeRunResult> };

type ClaimedRun = { status: "ready"; row: CodeRun; reuseName: string | null };

/** A sandbox whose last run timed out or never finished may still be busy, so the next run forks. */
const REUSABLE_STOPS = new Set<CodeRunResult["stop"]>(["done", "error", "tooMuchOutput"]);

const MAX_RUN_LIFE_MS =
  Math.max(...SANDBOX_LANGUAGE_IDS.map((language) => runBudgetMs(language))) + SANDBOX_FORK_MS;

function unavailable(runId: string): CodeRunResult {
  return { error: null, errorOutput: "", output: "", runId, stop: "unavailable" };
}

async function claimRun({
  input,
  transaction,
  viewer,
}: {
  input: CodeRunInput;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}): Promise<Exclude<RunAdmission, { status: "start" }> | ClaimedRun> {
  const { userId } = viewer;
  await lockUsageForViewer({ transaction, userId });
  const now = new Date();

  const existing = await transaction.query.codeRuns.findFirst({
    where: { requestId: input.requestId, userId },
  });

  if (existing?.finishedAt && existing.stop) {
    const errorOutput = existing.errorOutput ?? "";

    return {
      result: {
        error:
          existing.stop === "error"
            ? sandboxRunError(sandboxLanguageSchema.parse(existing.language), errorOutput)
            : null,
        errorOutput,
        output: existing.output ?? "",
        runId: existing.id,
        stop: existing.stop,
      },
      status: "replay",
    };
  }

  const activeSince = new Date(now.getTime() - MAX_RUN_LIFE_MS);

  if (existing) {
    return existing.startedAt > activeSince
      ? { status: "alreadyRunning" }
      : { result: unavailable(existing.id), status: "replay" };
  }

  const active = await transaction.query.codeRuns.findFirst({
    where: { finishedAt: { isNull: true }, startedAt: { gt: activeSince }, userId },
  });

  if (active) {
    return { status: "alreadyRunning" };
  }

  const id = randomUUID();

  const { decision } = await claimUsageInTransaction({
    costMicros: sandboxCostMicros(input.language),
    generated: false,
    kind: "codeRun",
    now,
    targetId: id,
    transaction,
    viewer,
  });

  if (decision.status !== "allowed") {
    return decision;
  }

  const latest = await transaction.query.codeRuns.findFirst({
    orderBy: { startedAt: "desc" },
    where: {
      language: input.language,
      startedAt: { gt: new Date(now.getTime() - SANDBOX_IDLE_MS - MAX_RUN_LIFE_MS) },
      userId,
    },
  });

  const reuseName =
    latest?.finishedAt &&
    latest.stop &&
    REUSABLE_STOPS.has(latest.stop) &&
    latest.finishedAt.getTime() > now.getTime() - SANDBOX_IDLE_MS
      ? latest.sandboxName
      : null;

  const row = foundRow(
    await transaction
      .insert(tables.codeRuns)
      .values({
        id,
        input: input.input ?? [],
        language: input.language,
        requestId: input.requestId,
        sandboxName: `run-${id}`,
        startedAt: now,
        userId,
      })
      .returning(),
  );

  return { reuseName, row, status: "ready" };
}

type Attempt =
  | { result: CodeRunResult; sandboxName: string }
  | { error?: unknown; started: boolean };

/**
 * `started` once the sandbox holds the program and begins compiling or running it; `error` is why
 * the sandbox couldn't open or run it.
 */
async function attemptRun({
  input,
  onPhase,
  open,
  runId,
  sandboxName,
}: {
  input: CodeRunInput;
  onPhase: (phase: CodeRunPhase) => void;
  open: () => Promise<ProgramSandbox>;
  runId: string;
  sandboxName: string;
}): Promise<Attempt> {
  const { data: sandbox, error: openError } = await safeAsync(open);

  if (!sandbox) {
    return { error: openError, started: false };
  }

  let started = false;

  const executed = await safeAsync(() =>
    executeSandboxProgram({
      ...input,
      input: input.input ?? [],
      onPhase: (phase) => {
        started = true;
        onPhase(phase);
      },
      runId,
      sandbox,
    }),
  );

  if (executed.error) {
    await safeAsync(() => sandbox.stop());
    return { error: executed.error, started };
  }

  return { result: executed.data, sandboxName };
}

async function runInSandboxes({
  claim,
  input,
  onPhase,
}: {
  claim: ClaimedRun;
  input: CodeRunInput;
  onPhase: (phase: CodeRunPhase) => void;
}): Promise<Attempt> {
  const { row, reuseName } = claim;
  const runId = row.id;
  const timeoutMs = runBudgetMs(input.language) + SANDBOX_IDLE_MS;

  const deadline = AbortSignal.timeout(
    Math.max(
      1,
      row.startedAt.getTime() + runBudgetMs(input.language) + SANDBOX_FORK_MS - Date.now(),
    ),
  );

  onPhase("starting");

  const reused: Attempt = reuseName
    ? await attemptRun({
        input,
        onPhase,
        open: () =>
          sandboxDriver.reuse({ deadline, language: input.language, name: reuseName, timeoutMs }),
        runId,
        sandboxName: reuseName,
      })
    : { started: false };

  return "result" in reused || reused.started
    ? reused
    : attemptRun({
        input,
        onPhase,
        open: () =>
          sandboxDriver.fork({
            deadline,
            language: input.language,
            name: row.sandboxName,
            timeoutMs,
          }),
        runId,
        sandboxName: row.sandboxName,
      });
}

async function finishRun({ attempt, row }: { attempt: Attempt; row: CodeRun }) {
  const result = "result" in attempt ? attempt.result : unavailable(row.id);
  const charged = "result" in attempt || attempt.started;

  const userId = await db.transaction(async (transaction) => {
    const updated = foundRow(
      await transaction
        .update(tables.codeRuns)
        .set({
          errorOutput: result.errorOutput,
          finishedAt: new Date(),
          output: result.output,
          sandboxName: "result" in attempt ? attempt.sandboxName : row.sandboxName,
          stop: result.stop,
        })
        .where(eq(tables.codeRuns.id, row.id))
        .returning({ userId: tables.codeRuns.userId }),
    );

    if (!charged) {
      await refundUsageInTransaction({
        kind: "codeRun",
        targetId: row.id,
        transaction,
        userId: updated.userId,
      });
    }

    return updated.userId;
  });

  if (!charged) {
    revalidateCacheTags([getAllowanceCacheTag(userId)]);
  }

  return result;
}

/** The run's row finishes whatever happens to the run, so it never holds the learner's next one. */
async function runClaimedProgram({
  claim,
  input,
  onPhase,
}: {
  claim: ClaimedRun;
  input: CodeRunInput;
  onPhase: (phase: CodeRunPhase) => void;
}): Promise<CodeRunResult> {
  const attempt = await safeAsync(() => runInSandboxes({ claim, input, onPhase }));
  const result = await finishRun({ attempt: attempt.data ?? { started: false }, row: claim.row });

  if (attempt.error) {
    throw attempt.error;
  }

  if ("error" in attempt.data) {
    reportFailure("A learner's program couldn't run", {
      error: attempt.data.error,
      key: claim.row.language,
      tags: { "code_run.id": claim.row.id },
    });
  }

  return result;
}

export async function runLearnerProgram(input: CodeRunInput): Promise<RunAdmission> {
  sandboxLanguageSchema.parse(input.language);

  const viewer = await getEntitlementViewer();

  if (!viewer) {
    return { status: "unauthorized" };
  }

  const claim = await db.transaction((transaction) => claimRun({ input, transaction, viewer }));

  if (claim.status !== "ready") {
    return claim;
  }

  revalidateCacheTags([getAllowanceCacheTag(viewer.userId)]);

  return { run: (onPhase) => runClaimedProgram({ claim, input, onPhase }), status: "start" };
}
