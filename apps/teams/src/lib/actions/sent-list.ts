import "server-only";
import { type readPeopleFrom } from "@zoonk/core/teams/joining/import-people";

type SentList = Parameters<typeof readPeopleFrom>[0]["list"];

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
