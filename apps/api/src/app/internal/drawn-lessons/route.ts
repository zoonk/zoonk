import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { isFromOurApps } from "@/lib/own-apps";
import { readBody } from "@/lib/request-input";
import { publishDrawnLesson } from "@zoonk/core/brands/courses/publish-drawn-lesson";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { NextResponse } from "next/server";
import { z } from "zod";

const askSchema = z.strictObject({ edits: z.unknown(), organizationId: uuidSchema() });

/**
 * A company's dashboard asks this with the cookie of whoever pressed Publish, since the browser that lays a drawing out
 * is only here. Core reads who they are, their company and what they sent.
 */
async function publish(request: Request) {
  if (!isFromOurApps(request)) {
    return errors.unauthorized();
  }

  const { edits, organizationId } = await readBody(request, askSchema);
  return NextResponse.json(await publishDrawnLesson({ input: edits, organizationId }));
}

export const POST = withApiErrorBoundary("/internal/drawn-lessons", publish);
