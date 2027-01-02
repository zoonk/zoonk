import "server-only";
import { toPrivateFileResponse } from "../../files/private-file-response";
import { type OwnFile } from "../../files/read-own-file";

/** A file somebody sent to a school, or null. What a browser shouldn't simply show is saved instead. */
export async function showSchoolFile({
  file,
  headers,
  savedAs,
  shown,
}: {
  file: OwnFile;
  headers: Headers;
  /** The name it's saved under. Without one the browser picks. */
  savedAs?: string;
  /** The kinds a browser shows. */
  shown: RegExp;
}): Promise<Response | null> {
  if (file.status === "notFound" || file.status === "unauthorized") {
    return null;
  }

  const response = await toPrivateFileResponse({ file, range: headers.get("range") });

  if (file.status === "ready" && !shown.test(file.contentType)) {
    const name = savedAs === undefined ? "" : `; filename="${savedAs}"`;
    response.headers.set("content-disposition", `attachment${name}`);
  }

  return response;
}
