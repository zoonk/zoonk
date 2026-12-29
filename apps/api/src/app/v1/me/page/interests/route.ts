import { withApiErrorBoundary } from "@/lib/api-handler";
import { ownPageWriteResponse } from "@/lib/people/own-page-response";
import { readBody } from "@/lib/request-input";
import { newInterestSchema } from "@zoonk/core/people/profile/inputs";
import { addPageInterest } from "@zoonk/core/people/profile/interests";

async function addInterest(request: Request) {
  return ownPageWriteResponse(await addPageInterest(await readBody(request, newInterestSchema)));
}

export const POST = withApiErrorBoundary("/v1/me/page/interests", addInterest);
