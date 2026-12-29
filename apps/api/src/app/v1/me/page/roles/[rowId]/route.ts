import { withApiErrorBoundary } from "@/lib/api-handler";
import { pageRowPathParamsSchema } from "@/lib/openapi/schemas/people";
import { ownPageWriteResponse } from "@/lib/people/own-page-response";
import { readBody, readPathParams } from "@/lib/request-input";
import { roleInputSchema } from "@zoonk/core/people/profile/inputs";
import { removePageRow } from "@zoonk/core/people/profile/remove";
import { savePageRole } from "@zoonk/core/people/profile/roles";

type Context = RouteContext<"/v1/me/page/roles/[rowId]">;

async function saveRole(request: Request, context: Context) {
  const [input, { rowId }] = await Promise.all([
    readBody(request, roleInputSchema),
    readPathParams(context, pageRowPathParamsSchema),
  ]);

  return ownPageWriteResponse(await savePageRole({ id: rowId, input }));
}

async function removeRole(_request: Request, context: Context) {
  const { rowId } = await readPathParams(context, pageRowPathParamsSchema);
  return ownPageWriteResponse(await removePageRow({ id: rowId, section: "roles" }));
}

export const PUT = withApiErrorBoundary("/v1/me/page/roles/[rowId]", saveRole);
export const DELETE = withApiErrorBoundary("/v1/me/page/roles/[rowId]", removeRole);
