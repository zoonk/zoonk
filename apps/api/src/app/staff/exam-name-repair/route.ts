import { createErrorResponse, errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody, readQueryParams } from "@/lib/request-input";
import { readClientRun } from "@/workflows/_shared/run-activity";
import { startOnce } from "@/workflows/_shared/run-token";
import { repairExamWordsWorkflow } from "@/workflows/staff/repair-exam-words-workflow";
import { STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { getStaffActor } from "@zoonk/core/staff/get-staff-actor";
import { repairExamNames } from "@zoonk/core/staff/repair-exam-names";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { NextResponse } from "next/server";
import { parseWorkflowName } from "workflow/observability";
import { z } from "zod";

const inputSchema = z.union([
  z.strictObject({ apply: z.boolean().default(false), goalId: uuidSchema() }),
  z.strictObject({
    after: uuidSchema().optional(),
    apply: z.boolean().default(false),
    examBlueprintId: uuidSchema().optional(),
  }),
]);

const runQuery = z.strictObject({ runId: z.string().trim().min(1).max(100) });

async function repairNames(request: Request) {
  const input = await readBody(request, inputSchema);
  const result = await repairExamNames(input);

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status === "missingScope" && input.apply) {
    return createErrorResponse({
      code: "REPAIR_SCOPE_REQUIRED",
      message: "Log in with pnpm zoonk login --repair to apply repairs.",
      status: httpStatus.forbidden,
    });
  }

  if (result.status !== "ready") {
    return errors.forbidden();
  }

  const { next, report } = result;

  if (input.apply && report?.status === "needsWords") {
    const { examBlueprintId, language } = report;

    const runId = await startOnce(
      repairExamWordsWorkflow,
      [{ examBlueprintId, language }],
      `repair-exam-words:${examBlueprintId}:${language}`,
    );

    return NextResponse.json({ runId }, { status: httpStatus.accepted });
  }

  return NextResponse.json({ next, report });
}

async function readRepairRun(request: Request) {
  const { runId } = readQueryParams(request, runQuery);
  const actor = await getStaffActor(STAFF_REPAIR_SCOPE);

  if (actor.status !== "ready") {
    return actor.status === "unauthorized" ? errors.unauthorized() : errors.forbidden();
  }

  const run = await readClientRun(runId);

  if (run.outcome === "unknown") {
    return errors.serviceUnavailable();
  }

  if (
    run.outcome !== "found" ||
    parseWorkflowName(run.workflowName)?.functionName !== "repairExamWordsWorkflow"
  ) {
    return errors.notFound("Exam wording run not found");
  }

  return NextResponse.json({ status: run.status });
}

export const GET = withApiErrorBoundary(readRepairRun);
export const POST = withApiErrorBoundary(repairNames);
