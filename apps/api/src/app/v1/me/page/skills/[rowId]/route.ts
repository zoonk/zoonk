import { withApiErrorBoundary } from "@/lib/api-handler";
import { pageRowPathParamsSchema } from "@/lib/openapi/schemas/people";
import { ownPageWriteResponse } from "@/lib/people/own-page-response";
import { readBody, readPathParams } from "@/lib/request-input";
import { skillInputSchema } from "@zoonk/core/people/profile/inputs";
import { removePageRow } from "@zoonk/core/people/profile/remove";
import { savePageSkill } from "@zoonk/core/people/profile/skills";

type Context = RouteContext<"/v1/me/page/skills/[rowId]">;

async function saveSkill(request: Request, context: Context) {
  const [input, { rowId }] = await Promise.all([
    readBody(request, skillInputSchema),
    readPathParams(context, pageRowPathParamsSchema),
  ]);

  return ownPageWriteResponse(await savePageSkill({ id: rowId, input }));
}

async function removeSkill(_request: Request, context: Context) {
  const { rowId } = await readPathParams(context, pageRowPathParamsSchema);
  return ownPageWriteResponse(await removePageRow({ id: rowId, section: "skills" }));
}

export const PUT = withApiErrorBoundary("/v1/me/page/skills/[rowId]", saveSkill);
export const DELETE = withApiErrorBoundary("/v1/me/page/skills/[rowId]", removeSkill);
