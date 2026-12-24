import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { toOwnFileResponse } from "../../files/read-own-file";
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
  const file = isUuid(deliveryId)
    ? await readAnswerFile({ deliveryId, ifNoneMatch: headers.get("if-none-match"), which })
    : ({ status: "notFound" } as const);

  if (file.status === "notFound" || file.status === "unauthorized") {
    return null;
  }

  const response = await toOwnFileResponse({ file, range: headers.get("range") });

  // Anything a browser doesn't simply show is saved instead.
  if (file.status === "ready" && !SHOWN.test(file.contentType)) {
    response.headers.set("content-disposition", "attachment");
  }

  return response;
}
