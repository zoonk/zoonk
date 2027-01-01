import { withApiErrorBoundary } from "@/lib/api-handler";
import { pageRowPathParamsSchema } from "@/lib/openapi/schemas/people";
import { ownPageWriteResponse } from "@/lib/people/own-page-response";
import { readBody, readPathParams } from "@/lib/request-input";
import { interestInputSchema } from "@zoonk/core/people/profile/inputs";
import { savePageInterest } from "@zoonk/core/people/profile/interests";
import { removePageRow } from "@zoonk/core/people/profile/remove";

type Context = RouteContext<"/v1/me/page/interests/[rowId]">;

async function saveInterest(request: Request, context: Context) {
  const [input, { rowId }] = await Promise.all([
    readBody(request, interestInputSchema),
    readPathParams(context, pageRowPathParamsSchema),
  ]);

  return ownPageWriteResponse(await savePageInterest({ id: rowId, input }));
}

async function removeInterest(_request: Request, context: Context) {
  const { rowId } = await readPathParams(context, pageRowPathParamsSchema);
  return ownPageWriteResponse(await removePageRow({ id: rowId, section: "interests" }));
}

export const PUT = withApiErrorBoundary("/v1/me/page/interests/[rowId]", saveInterest);
export const DELETE = withApiErrorBoundary("/v1/me/page/interests/[rowId]", removeInterest);
