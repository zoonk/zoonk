import {
  type LibraryImageRequest,
  prepareLibraryImage,
  renderLibraryImage,
} from "@zoonk/core/library/media/_utils/draw-library-image";
import { resolvePicture } from "@zoonk/core/library/media/resolve-picture";
import { resolveIdentity } from "../_shared/library-identity";

async function prepareImageStep(input: LibraryImageRequest) {
  "use step";
  return prepareLibraryImage(input);
}

async function renderImageStep(input: Parameters<typeof renderLibraryImage>[0]) {
  "use step";
  return renderLibraryImage(input);
}

export async function drawPicture(input: LibraryImageRequest) {
  return resolvePicture(input, {
    prepare: prepareImageStep,
    render: renderImageStep,
    resolve: resolveIdentity,
  });
}
