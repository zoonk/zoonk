import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { ownPageRefusal } from "@/lib/people/own-page-response";
import { getOwnShare } from "@zoonk/core/people/share/get-own-share";
import { NextResponse } from "next/server";

async function getShare() {
  const result = await getOwnShare();

  if (result.status === "ready") {
    return NextResponse.json(result.share);
  }

  return result.status === "private" ? accessError("notFound") : ownPageRefusal(result);
}

export const GET = withApiErrorBoundary("/v1/me/page/share", getShare);
