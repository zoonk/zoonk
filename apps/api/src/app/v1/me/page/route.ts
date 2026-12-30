import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { ownPageRefusal, ownPageWriteResponse } from "@/lib/people/own-page-response";
import { readBody } from "@/lib/request-input";
import { getOwnPage } from "@zoonk/core/people/profile/get-own-page";
import { pageDetailsInputSchema } from "@zoonk/core/people/profile/inputs";
import { saveOwnPageDetails } from "@zoonk/core/people/profile/save-details";
import { NextResponse } from "next/server";

async function getPage() {
  const result = await getOwnPage();

  return result.status === "ready"
    ? NextResponse.json(withApiImageUrls(result.page))
    : ownPageRefusal(result);
}

async function updatePage(request: Request) {
  const input = await readBody(request, pageDetailsInputSchema);
  return ownPageWriteResponse(await saveOwnPageDetails(input));
}

export const GET = withApiErrorBoundary("/v1/me/page", getPage);
export const PATCH = withApiErrorBoundary("/v1/me/page", updatePage);
