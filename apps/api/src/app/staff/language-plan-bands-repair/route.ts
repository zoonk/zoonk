import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { startOnce } from "@/workflows/_shared/run-token";
import {
  fillLanguageBandsWorkflow,
  getLanguageBandsToken,
} from "@/workflows/language/fill-language-bands-workflow";
import { repairLanguagePlanBands } from "@zoonk/core/staff/repair-language-plan-bands";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { NextResponse } from "next/server";
import { z } from "zod";
import { loginRefusal } from "../content-fixes/_utils/response";

const inputSchema = z.strictObject({
  after: uuidSchema().optional(),
  apply: z.boolean().default(false),
  goalId: uuidSchema().optional(),
});

export const POST = withApiErrorBoundary(
  "/staff/language-plan-bands-repair",
  async (request: Request) => {
    const input = await readBody(request, inputSchema);
    const result = await repairLanguagePlanBands(input);

    if (result.status !== "ready") {
      return loginRefusal(result.status);
    }

    const { status: _status, ...body } = result;

    const started = input.apply
      ? await Promise.all(
          body.short.map(({ goalId }) =>
            startOnce(fillLanguageBandsWorkflow, [{ goalId }], getLanguageBandsToken(goalId)),
          ),
        )
      : [];

    return NextResponse.json({ ...body, started: started.length });
  },
);
