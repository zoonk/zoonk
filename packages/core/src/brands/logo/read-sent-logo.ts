import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { drawLogo } from "./draw-logo";

/** A smaller picture blurs on a phone. */
const MIN_EDGE = 96;

type SentLogo =
  | { image: Buffer; status: "ready" }
  | { status: "tooSmall" }
  | { status: "unreadable" };

/** The picture somebody sent for their company's mark, drawn as every mark shows it. */
export async function readSentLogo(sent: Uint8Array): Promise<SentLogo> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- The person hears that this file can't be used.
  const { data: logo } = await safeAsync(() => drawLogo(sent));

  if (!logo) {
    return { status: "unreadable" };
  }

  return logo.edge < MIN_EDGE ? { status: "tooSmall" } : { image: logo.image, status: "ready" };
}
