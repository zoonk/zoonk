import { withApiErrorBoundary } from "@/lib/api-handler";
import { pageRowPathParamsSchema } from "@/lib/openapi/schemas/people";
import { ownPageWriteResponse } from "@/lib/people/own-page-response";
import { readBody, readPathParams } from "@/lib/request-input";
import { projectInputSchema } from "@zoonk/core/people/profile/inputs";
import { savePageProject } from "@zoonk/core/people/profile/projects";
import { removePageRow } from "@zoonk/core/people/profile/remove";

type Context = RouteContext<"/v1/me/page/projects/[rowId]">;

async function saveProject(request: Request, context: Context) {
  const [input, { rowId }] = await Promise.all([
    readBody(request, projectInputSchema),
    readPathParams(context, pageRowPathParamsSchema),
  ]);

  return ownPageWriteResponse(await savePageProject({ id: rowId, input }));
}

async function removeProject(_request: Request, context: Context) {
  const { rowId } = await readPathParams(context, pageRowPathParamsSchema);
  return ownPageWriteResponse(await removePageRow({ id: rowId, section: "projects" }));
}

export const PUT = withApiErrorBoundary("/v1/me/page/projects/[rowId]", saveProject);
export const DELETE = withApiErrorBoundary("/v1/me/page/projects/[rowId]", removeProject);
