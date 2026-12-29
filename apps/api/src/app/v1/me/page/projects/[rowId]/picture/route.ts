import { withApiErrorBoundary } from "@/lib/api-handler";
import { pageRowPathParamsSchema } from "@/lib/openapi/schemas/people";
import { ownPageWriteResponse, savePictureResponse } from "@/lib/people/own-page-response";
import { readBody, readPathParams } from "@/lib/request-input";
import { pagePictureInputSchema } from "@zoonk/core/people/pictures/contract";
import { removePagePicture, savePagePicture } from "@zoonk/core/people/pictures/save-picture";

type Context = RouteContext<"/v1/me/page/projects/[rowId]/picture">;

async function savePicture(request: Request, context: Context) {
  const [{ pathname }, { rowId }] = await Promise.all([
    readBody(request, pagePictureInputSchema),
    readPathParams(context, pageRowPathParamsSchema),
  ]);

  return savePictureResponse(
    await savePagePicture({ pathname, target: { id: rowId, kind: "project" } }),
  );
}

async function removePicture(_request: Request, context: Context) {
  const { rowId } = await readPathParams(context, pageRowPathParamsSchema);
  return ownPageWriteResponse(await removePagePicture({ id: rowId, kind: "project" }));
}

export const PUT = withApiErrorBoundary("/v1/me/page/projects/[rowId]/picture", savePicture);
export const DELETE = withApiErrorBoundary("/v1/me/page/projects/[rowId]/picture", removePicture);
