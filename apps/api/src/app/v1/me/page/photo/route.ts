import { withApiErrorBoundary } from "@/lib/api-handler";
import { ownPageWriteResponse, savePictureResponse } from "@/lib/people/own-page-response";
import { readBody } from "@/lib/request-input";
import { pagePictureInputSchema } from "@zoonk/core/people/pictures/contract";
import { removePagePicture, savePagePicture } from "@zoonk/core/people/pictures/save-picture";

async function savePhoto(request: Request) {
  const { pathname } = await readBody(request, pagePictureInputSchema);
  return savePictureResponse(await savePagePicture({ pathname, target: { kind: "photo" } }));
}

async function removePhoto() {
  return ownPageWriteResponse(await removePagePicture({ kind: "photo" }));
}

export const PUT = withApiErrorBoundary("/v1/me/page/photo", savePhoto);
export const DELETE = withApiErrorBoundary("/v1/me/page/photo", removePhoto);
