import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { ownPageRefusal } from "@/lib/people/own-page-response";
import { readBody } from "@/lib/request-input";
import { reviewRequestInputSchema } from "@zoonk/core/people/safety/contract";
import { askForPageReview } from "@zoonk/core/people/safety/report";
import { httpStatus } from "@zoonk/utils/http-status";

async function askForReview(request: Request) {
  const { words } = await readBody(request, reviewRequestInputSchema);
  const result = await askForPageReview(words);

  if (result.status === "reported") {
    return new Response(null, { status: httpStatus.noContent });
  }

  return result.status === "notFound" ? accessError(result.status) : ownPageRefusal(result);
}

export const POST = withApiErrorBoundary("/v1/me/page/review-requests", askForReview);
