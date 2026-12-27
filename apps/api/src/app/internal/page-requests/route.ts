import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { isFromOurApps } from "@/lib/own-apps";
import { readBody } from "@/lib/request-input";
import { startPageRequest } from "@/workflows/pages/start-page-request";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { NextResponse } from "next/server";
import { z } from "zod";

const schema = z.strictObject({ requestId: uuidSchema() });

async function startRequestedPage(request: Request) {
  if (!isFromOurApps(request)) {
    return errors.unauthorized();
  }

  const { requestId } = await readBody(request, schema);
  await startPageRequest(requestId);

  return NextResponse.json({ started: true });
}

export const POST = withApiErrorBoundary("/internal/page-requests", startRequestedPage);
