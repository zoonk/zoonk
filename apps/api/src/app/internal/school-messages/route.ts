import { errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { schoolMessagesWorkflow } from "@/workflows/schools/school-messages-workflow";
import { FOLLOW_UP_SECRET_HEADER } from "@zoonk/core/follow-ups/follow-up-contract";
import { matchesSharedSecret } from "@zoonk/utils/shared-secret";
import { NextResponse } from "next/server";
import { start } from "workflow/api";
import { z } from "zod";

const askedSchema = z.object({ at: z.iso.datetime().optional() });

/** The schools app asks this right after somebody wrote or answered. The run reads who from the database. */
async function sendNow(request: Request) {
  if (
    !matchesSharedSecret(
      process.env.APP_FOLLOW_UP_SECRET,
      request.headers.get(FOLLOW_UP_SECRET_HEADER),
    )
  ) {
    return errors.unauthorized();
  }

  const asked = askedSchema.safeParse(await request.json());

  if (!asked.success) {
    return errors.badRequest("`at` is a moment, or left out for now");
  }

  const { runId } = await start(schoolMessagesWorkflow, [asked.data]);
  return NextResponse.json({ runId }, { status: httpStatus.accepted });
}

export const POST = withApiErrorBoundary("/internal/school-messages", sendNow);
