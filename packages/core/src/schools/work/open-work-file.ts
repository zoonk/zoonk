import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { showSchoolFile } from "../data/show-school-file";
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
  return isUuid(workId)
    ? showSchoolFile({
        file: await readWorkFile({ ifNoneMatch: headers.get("if-none-match"), name, workId }),
        headers,
        savedAs: name,
        shown: SHOWN,
      })
    : null;
}
