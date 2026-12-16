import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { repairWarmUp } from "@zoonk/core/staff/repair-warm-up";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { NextResponse } from "next/server";
import { z } from "zod";
import { loginRefusal } from "../content-fixes/_utils/response";

const inputSchema = z.strictObject({ apply: z.boolean().default(false), goalId: uuidSchema() });

export const POST = withApiErrorBoundary("/staff/warm-up-repair", async (request: Request) => {
  const result = await repairWarmUp(await readBody(request, inputSchema));

  switch (result.status) {
    case "unauthorized":
    case "forbidden":
    case "missingScope":
      return loginRefusal(result.status);
    case "notFound":
      return errors.notFound();
    default:
      return NextResponse.json(result);
  }
});
