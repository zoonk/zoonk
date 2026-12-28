import { withApiErrorBoundary } from "@/lib/api-handler";
import { ownPageWriteResponse } from "@/lib/people/own-page-response";
import { readBody } from "@/lib/request-input";
import { pageVisibilityInputSchema } from "@zoonk/core/people/profile/inputs";
import { setPageVisibility } from "@zoonk/core/people/profile/visibility";

async function save(request: Request) {
  return ownPageWriteResponse(
    await setPageVisibility(await readBody(request, pageVisibilityInputSchema)),
  );
}

export const PUT = withApiErrorBoundary("/v1/me/page/visibility", save);
