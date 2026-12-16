import { acceptedGeneration } from "@/lib/accepted-generation";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { startCallWriting } from "@/lib/call-writing";
import { conversationRefusalError } from "@/lib/language-errors";
import { readBody, readQueryParams } from "@/lib/request-input";
import {
  callPreparationSchema,
  callSourceSchema,
} from "@zoonk/core/language/conversations/call-page-contract";
import { getCallPage } from "@zoonk/core/language/conversations/get-call-page";
import { prepareCall } from "@zoonk/core/language/conversations/prepare-call";
import { NextResponse } from "next/server";

async function readPage(request: Request) {
  const result = await getCallPage(readQueryParams(request, callSourceSchema));

  return result.status === "ready"
    ? NextResponse.json(result.page)
    : conversationRefusalError(result);
}

async function prepare(request: Request) {
  const result = await prepareCall(await readBody(request, callPreparationSchema));

  if (result.status === "preparing") {
    return acceptedGeneration(await startCallWriting(result.writing));
  }

  return result.status === "ready"
    ? NextResponse.json(result.page)
    : conversationRefusalError(result);
}

export const GET = withApiErrorBoundary("/v1/call-page", readPage);
export const POST = withApiErrorBoundary("/v1/call-page", prepare);
