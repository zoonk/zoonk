import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { repairPictureBackgrounds } from "@zoonk/core/staff/repair-picture-backgrounds";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { NextResponse } from "next/server";
import { z } from "zod";
import { loginRefusal } from "../content-fixes/_utils/response";

const inputSchema = z.strictObject({
  after: uuidSchema().optional(),
  apply: z.boolean().default(false),
});

/** One page of the release repair that stores transparent lesson pictures on white. */
export const POST = withApiErrorBoundary(
  "/staff/picture-background-repair",
  async (request: Request) => {
    const result = await repairPictureBackgrounds(await readBody(request, inputSchema));

    if (result.status !== "ready") {
      return loginRefusal(result.status);
    }

    const { status: _status, ...body } = result;
    return NextResponse.json(body);
  },
);
