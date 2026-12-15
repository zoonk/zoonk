import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { repairLanguagePlanSizes } from "@zoonk/core/staff/repair-language-plan-sizes";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { NextResponse } from "next/server";
import { z } from "zod";
import { loginRefusal } from "../content-fixes/_utils/response";

const inputSchema = z.strictObject({
  after: uuidSchema().optional(),
  apply: z.boolean().default(false),
  plan: z.strictObject({ graphId: uuidSchema(), id: uuidSchema() }).optional(),
});

export const POST = withApiErrorBoundary(
  "/staff/language-plan-size-repair",
  async (request: Request) => {
    const result = await repairLanguagePlanSizes(await readBody(request, inputSchema));

    if (result.status !== "ready") {
      return loginRefusal(result.status);
    }

    const { status: _status, ...body } = result;
    return NextResponse.json(body);
  },
);
