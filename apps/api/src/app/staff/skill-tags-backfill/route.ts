import { createErrorResponse, errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { startOnce } from "@/workflows/_shared/run-token";
import {
  getSkillLevelsToken,
  skillLevelsWorkflow,
} from "@/workflows/language/skill-levels-workflow";
import { prepareSkillTagsBackfill } from "@zoonk/core/staff/skill-tags-backfill";
import { NextResponse } from "next/server";
import { z } from "zod";

const inputSchema = z.strictObject({ apply: z.boolean().default(false) });

function refuse({
  apply,
  status,
}: {
  apply: boolean;
  status: "forbidden" | "missingScope" | "unauthorized";
}) {
  if (status === "unauthorized") {
    return errors.unauthorized();
  }

  return status === "missingScope" && apply
    ? createErrorResponse({
        code: "REPAIR_SCOPE_REQUIRED",
        message: "Log in with pnpm zoonk login --repair to apply repairs.",
        status: httpStatus.forbidden,
      })
    : errors.forbidden();
}

async function backfillSkillTags(request: Request) {
  const input = await readBody(request, inputSchema);
  const result = await prepareSkillTagsBackfill(input);

  if (result.status === "preview") {
    return NextResponse.json(result);
  }

  if (result.status !== "apply") {
    return refuse({ apply: input.apply, status: result.status });
  }

  if (result.owed === 0) {
    return NextResponse.json({ owed: 0, status: "unchanged" });
  }

  const runId = await startOnce(
    skillLevelsWorkflow,
    [{ skillIds: result.skillIds, wait: "later" }],
    getSkillLevelsToken("staff-backfill"),
  );

  return NextResponse.json({ owed: result.owed, runId, status: "started" });
}

export const POST = withApiErrorBoundary(backfillSkillTags);
