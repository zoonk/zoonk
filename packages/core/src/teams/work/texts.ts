import "server-only";
import { createHash } from "node:crypto";
import { type TeamsText } from "@zoonk/db";
import { type SystemDb } from "../access/system-db";

export function hashText(words: string): string {
  return createHash("sha256").update(words).digest("hex");
}

/** Keeps the exact words somebody is shown, once however many people see them, and returns their hash. */
export async function keepText(
  db: { teamsText: Pick<SystemDb["teamsText"], "createMany"> },
  text: Pick<TeamsText, "kind" | "language" | "title" | "words">,
): Promise<string> {
  const hash = hashText(text.words);
  await db.teamsText.createMany({ data: [{ ...text, hash }], skipDuplicates: true });
  return hash;
}
