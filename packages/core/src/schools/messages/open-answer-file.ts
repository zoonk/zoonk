import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { showSchoolFile } from "../data/show-school-file";
import { readAnswerFile } from "./answer-files";

/** Ours are drawn again as WebP, so no other picture is one we stored. */
const SHOWN = /^(?:audio\/[\w.+-]+|image\/webp|application\/pdf)$/u;

/** What a family sent back, for whoever it went to, or null. Every opening asks who may see it now. */
export async function openAnswerFile({
  deliveryId,
  headers,
  which,
}: {
  deliveryId: string;
  headers: Headers;
  which: string;
}): Promise<Response | null> {
  return isUuid(deliveryId)
    ? showSchoolFile({
        file: await readAnswerFile({
          deliveryId,
          ifNoneMatch: headers.get("if-none-match"),
          which,
        }),
        headers,
        shown: SHOWN,
      })
    : null;
}
