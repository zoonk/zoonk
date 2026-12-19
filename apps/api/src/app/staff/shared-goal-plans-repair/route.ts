import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { repairSharedGoalPlans } from "@zoonk/core/staff/repair-shared-goal-plans";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { NextResponse } from "next/server";
import { z } from "zod";
import { loginRefusal } from "../content-fixes/_utils/response";

const inputSchema = z.strictObject({
  apply: z.boolean().default(false),
  goalId: uuidSchema().optional(),
});

export const POST = withApiErrorBoundary(
  "/staff/shared-goal-plans-repair",
  async (request: Request) => {
    const input = await readBody(request, inputSchema);
    const result = await repairSharedGoalPlans(input);

    if (result.status !== "ready") {
      return loginRefusal(result.status);
    }

    const { status: _status, ...body } = result;
    return NextResponse.json({ ...body, next: null });
  },
);
