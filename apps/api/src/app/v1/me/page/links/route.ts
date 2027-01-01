import { withApiErrorBoundary } from "@/lib/api-handler";
import { ownPageWriteResponse } from "@/lib/people/own-page-response";
import { readBody } from "@/lib/request-input";
import { newLinkSchema } from "@zoonk/core/people/profile/inputs";
import { addPageLink } from "@zoonk/core/people/profile/links";

async function addLink(request: Request) {
  return ownPageWriteResponse(await addPageLink(await readBody(request, newLinkSchema)));
}

export const POST = withApiErrorBoundary("/v1/me/page/links", addLink);
