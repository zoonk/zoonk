import {
  type LibraryImageRequest,
  type LibraryPicture,
  type prepareLibraryImage,
  type renderLibraryImage,
} from "./_utils/draw-library-image";

export async function resolvePicture(
  input: LibraryImageRequest,
  { prepare, render }: { prepare: typeof prepareLibraryImage; render: typeof renderLibraryImage },
): Promise<LibraryPicture | null> {
  const plan = await prepare(input);

  if (!plan) {
    return null;
  }

  const request = { alt: input.alt, category: input.category, plan };

  const picture = await render({ ...request, correctBlank: false });

  if (picture !== "blank") {
    return picture;
  }

  const corrected = await render({ ...request, correctBlank: true });
  return corrected === "blank" ? null : corrected;
}
