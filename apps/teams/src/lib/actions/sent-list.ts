import "server-only";
import { type SentList } from "@zoonk/core/teams/joining/list/read-sent-rows";

/** The file somebody dropped, or what they pasted. */
export async function readSentList(form: FormData): Promise<SentList> {
  const file = form.get("file");
  const text = form.get("text");

  return file instanceof File
    ? {
        bytes: new Uint8Array(await file.arrayBuffer()),
        contentType: file.type,
        fileName: file.name,
      }
    : { fileName: null, text: typeof text === "string" ? text : "" };
}
