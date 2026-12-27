import {
  type LibraryImageRequest,
  type LibraryPicture,
  type prepareLibraryImage,
  type renderLibraryImage,
} from "./_utils/draw-library-image";

/** A drawing that can't be used is drawn once more, told what was wrong with it. */
export async function drawWithoutFlaw<Drawing extends object | null>({
  corrections,
  draw,
}: {
  corrections: readonly string[];
  draw: (corrections: readonly string[]) => Promise<Drawing | { flaw: string }>;
}): Promise<Drawing | null> {
  const first = await draw(corrections);

  if (!first || !("flaw" in first)) {
    return first;
  }

  const second = await draw([...corrections, first.flaw]);
  return second && "flaw" in second ? null : second;
}

export async function resolvePicture(
  input: LibraryImageRequest,
  { prepare, render }: { prepare: typeof prepareLibraryImage; render: typeof renderLibraryImage },
): Promise<LibraryPicture | null> {
  const plan = await prepare(input);

  if (!plan) {
    return null;
  }

  const request = { alt: input.alt, category: input.category, plan };

  return drawWithoutFlaw({
    corrections: [],
    draw: (corrections) => render({ ...request, corrections }),
  });
}
