import { withApiErrorBoundary } from "@/lib/api-handler";
import { pageRowPathParamsSchema } from "@/lib/openapi/schemas/people";
import { ownPageWriteResponse } from "@/lib/people/own-page-response";
import { readBody, readPathParams } from "@/lib/request-input";
import { linkInputSchema } from "@zoonk/core/people/profile/inputs";
import { savePageLink } from "@zoonk/core/people/profile/links";
import { removePageRow } from "@zoonk/core/people/profile/remove";

type Context = RouteContext<"/v1/me/page/links/[rowId]">;

async function saveLink(request: Request, context: Context) {
  const [input, { rowId }] = await Promise.all([
    readBody(request, linkInputSchema),
    readPathParams(context, pageRowPathParamsSchema),
  ]);

  return ownPageWriteResponse(await savePageLink({ id: rowId, input }));
}

async function removeLink(_request: Request, context: Context) {
  const { rowId } = await readPathParams(context, pageRowPathParamsSchema);
  return ownPageWriteResponse(await removePageRow({ id: rowId, section: "links" }));
}

export const PUT = withApiErrorBoundary("/v1/me/page/links/[rowId]", saveLink);
export const DELETE = withApiErrorBoundary("/v1/me/page/links/[rowId]", removeLink);
