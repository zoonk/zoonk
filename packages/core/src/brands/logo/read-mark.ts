import { safeAsync } from "@zoonk/utils/error";
import { drawLogo } from "./draw-logo";

/** A smaller picture blurs on a phone. */
const MIN_EDGE = 96;

export type UnusablePicture = { status: "tooSmall" | "unreadable" };

/** A file someone picked, as the square mark beside a name, or why it can't be one. */
export async function readMark(
  file: Uint8Array,
  options?: Parameters<typeof drawLogo>[1],
): Promise<Buffer | UnusablePicture> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- The person hears that this file can't be used.
  const { data: mark } = await safeAsync(() => drawLogo(file, options));

  if (!mark) {
    return { status: "unreadable" };
  }

  return mark.edge < MIN_EDGE ? { status: "tooSmall" } : mark.image;
}
