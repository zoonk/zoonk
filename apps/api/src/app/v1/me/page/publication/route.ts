import { withApiErrorBoundary } from "@/lib/api-handler";
import { ownPageWriteResponse, publishPageResponse } from "@/lib/people/own-page-response";
import { readBody } from "@/lib/request-input";
import { pagePublicationInputSchema } from "@zoonk/core/people/publish/contract";
import { publishOwnPage, unpublishOwnPage } from "@zoonk/core/people/publish/publish-page";

async function publish(request: Request) {
  return publishPageResponse(
    await publishOwnPage(await readBody(request, pagePublicationInputSchema)),
  );
}

async function unpublish() {
  return ownPageWriteResponse(await unpublishOwnPage());
}

export const PUT = withApiErrorBoundary("/v1/me/page/publication", publish);
export const DELETE = withApiErrorBoundary("/v1/me/page/publication", unpublish);
