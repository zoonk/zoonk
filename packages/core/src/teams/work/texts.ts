import "server-only";
import { tables, type TeamsText } from "@zoonk/db";
import { sha256 } from "@zoonk/utils/sha256";
import { type SystemDb } from "../access/system-db";

export async function keepText(
  db: { teamsText: Pick<SystemDb["teamsText"], "createMany"> },
  text: Pick<TeamsText, "kind" | "language" | "title" | "words">,
): Promise<string> {
  const hash = sha256(text.words);
  await db
    .insert(tables.teamsTexts)
    .values([{ ...text, hash }])
    .onConflictDoNothing();
  return hash;
}
