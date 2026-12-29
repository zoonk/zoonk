import { withApiErrorBoundary } from "@/lib/api-handler";
import { ownPageWriteResponse } from "@/lib/people/own-page-response";
import { readBody } from "@/lib/request-input";
import { pageOrderInputSchema } from "@zoonk/core/people/profile/inputs";
import { orderPageRows } from "@zoonk/core/people/profile/order";

async function save(request: Request) {
  return ownPageWriteResponse(await orderPageRows(await readBody(request, pageOrderInputSchema)));
}

export const PUT = withApiErrorBoundary("/v1/me/page/order", save);
