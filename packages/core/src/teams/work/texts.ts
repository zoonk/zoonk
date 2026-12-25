import "server-only";
import { type TeamsText, tables } from "@zoonk/db";
import { sha256 } from "@zoonk/utils/sha256";
import { type Adds } from "../access/open-door";

export async function keepText(
  db: Adds<"teamsTexts">,
  text: Pick<TeamsText, "kind" | "language" | "title" | "words">,
): Promise<string> {
  const hash = sha256(text.words);

  await db
    .insert(tables.teamsTexts)
    .values([{ ...text, hash }])
    .onConflictDoNothing();

  return hash;
}
