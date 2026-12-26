import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { drawLogo } from "../brands/logo/draw-logo";

/** A smaller picture blurs on a phone. */
const MIN_EDGE = 96;

export type UnusableMark = { status: "tooSmall" | "unreadable" };

/** A picture someone chose as the mark of their company or school. */
export async function readMark(image: Uint8Array): Promise<Buffer | UnusableMark> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- The person hears that this file can't be used.
  const { data: mark } = await safeAsync(() => drawLogo(image));

  if (!mark) {
    return { status: "unreadable" };
  }

  return mark.edge < MIN_EDGE ? { status: "tooSmall" } : mark.image;
}
