import { readPeopleFrom } from "../joining/import-people";

/** Brings a file with these words in it, as whoever is signed in. The list's id, or an empty one when it isn't read. */
export async function readPeopleText({
  company,
  text,
}: {
  company: string;
  text: string;
}): Promise<string> {
  const read = await readPeopleFrom({
    company,
    list: {
      bytes: new TextEncoder().encode(text),
      contentType: "text/csv",
      fileName: "people.csv",
    },
  });

  return read.status === "ready" ? read.data.id : "";
}
