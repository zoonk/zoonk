import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { repairLanguageBands } from "@zoonk/core/staff/repair-language-bands";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { NextResponse } from "next/server";
import { z } from "zod";
import { repairScopeRequired } from "../_utils/response";

const inputSchema = z.strictObject({ apply: z.boolean().default(false), goalId: uuidSchema() });

async function repairBands(request: Request) {
  const input = await readBody(request, inputSchema);
  const result = await repairLanguageBands(input);

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status === "missingScope" && input.apply) {
    return repairScopeRequired();
  }

  if (result.status === "missingScope" || result.status === "forbidden") {
    return errors.forbidden();
  }

  if (result.status === "notFound") {
    return errors.notFound("No active language goal with a written graph has this id");
  }

  return NextResponse.json(result);
}

export const POST = withApiErrorBoundary("/staff/language-bands-repair", repairBands);
