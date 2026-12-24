import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { toOwnFileResponse } from "../../files/read-own-file";
import { readWorkFile } from "./store-work-file";

const SHOWN = /^(?:audio|image)\/|^application\/pdf$/u;

/** One file somebody handed in, or null. Every opening asks who may see it now, and nobody else may keep a copy. */
export async function openWorkFile({
  headers,
  name,
  workId,
}: {
  headers: Headers;
  name: string;
  workId: string;
}): Promise<Response | null> {
  if (!isUuid(workId)) {
    return null;
  }

  const file = await readWorkFile({ ifNoneMatch: headers.get("if-none-match"), name, workId });

  if (file.status === "notFound" || file.status === "unauthorized") {
    return null;
  }

  const response = await toOwnFileResponse({ file, range: headers.get("range") });

  // Anything a browser doesn't simply show is saved instead.
  if (file.status === "ready" && !SHOWN.test(file.contentType)) {
    response.headers.set("content-disposition", `attachment; filename="${name}"`);
  }

  return response;
}
