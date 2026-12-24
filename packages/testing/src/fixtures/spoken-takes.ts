import { createHash, randomUUID } from "node:crypto";
import { type SpokenTake, db, foundRow, tables } from "@zoonk/db";
import { type FixtureAttrs } from "./_utils/fixture-attrs";

/** A lesson take heard as wrong and disputed now, unless `disputedAt` says otherwise. */
export async function spokenTakeFixture(
  attrs: FixtureAttrs<SpokenTake, "context" | "words"> & Pick<SpokenTake, "userId">,
) {
  return db
    .insert(tables.spokenTakes)
    .values({
      audioSha256: createHash("sha256").update("recording").digest("hex"),
      context: {},
      disputedAt: new Date(),
      id: randomUUID(),
      language: "en",
      mediaType: "audio/webm",
      questionId: randomUUID(),
      surface: "lesson",
      targetText: "How much is the rent?",
      transcript: "How much is the hent?",
      userLanguage: "pt",
      words: [],
      ...attrs,
    })
    .returning()
    .then(foundRow);
}
