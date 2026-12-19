import { errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { addSaying } from "@zoonk/core/profile/sayings/add-saying";
import { sayingInputSchema } from "@zoonk/core/profile/sayings/saying-contract";
import { type NextRequest, NextResponse } from "next/server";

async function createSaying(request: NextRequest) {
  const body = await readBody(request, sayingInputSchema);
  const result = await addSaying(body);

  if (result.status === "full") {
    return errors.badRequest("Remove a saying before adding another");
  }

  if (result.status !== "saved") {
    return result.status === "unauthorized" ? errors.unauthorized() : errors.notFound();
  }

  return NextResponse.json({ saying: result.saying }, { status: httpStatus.created });
}

export const POST = withApiErrorBoundary("/v1/me/sayings", createSaying);
