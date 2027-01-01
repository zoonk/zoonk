import { getShownSize } from "../_components/product-picture";
import { type PlayableLibraryStep } from "../lesson-player-types";

/** From here on, a picture beside its line would leave both too small. */
const WIDE_RATIO = 1.2;

/** The narrowest wide frame (`lesson-embed.css`). A picture with fewer pixels leaves a hole beside it. */
const WIDE_FRAME = 640;

/**
 * Where a wide frame puts a screen's picture: `beside` its words and buttons, or `over` them. One
 * that's `asked` about stands beside its answers whatever its shape. `none` has no picture.
 */
export type EmbedLayout = "asked" | "beside" | "none" | "over";

export function getEmbedLayout(step: PlayableLibraryStep | null): EmbedLayout {
  if (step?.kind === "hook" && step.content.variant === "guess" && step.image) {
    return "asked";
  }

  if ((step?.kind !== "explanation" && step?.kind !== "hook") || !step.image) {
    return "none";
  }

  const frame = step.kind === "explanation" ? step.content.frame : undefined;
  const { height, width } = getShownSize({ frame, image: step.image });
  return width >= WIDE_FRAME && width / height > WIDE_RATIO ? "over" : "beside";
}
