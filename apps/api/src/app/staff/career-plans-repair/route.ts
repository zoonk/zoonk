import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { repairCareerPlans } from "@zoonk/core/staff/repair-career-plans";
import { NextResponse } from "next/server";
import { z } from "zod";
import { loginRefusal } from "../content-fixes/_utils/response";

const inputSchema = z.strictObject({ apply: z.boolean().default(false) });

export const POST = withApiErrorBoundary("/staff/career-plans-repair", async (request: Request) => {
  const input = await readBody(request, inputSchema);
  const result = await repairCareerPlans(input);

  if (result.status !== "ready") {
    return loginRefusal(result.status);
  }

  const { status: _status, ...body } = result;
  // One page: the CLI reads `next` to know there are no more.
  return NextResponse.json({ ...body, next: null });
});
