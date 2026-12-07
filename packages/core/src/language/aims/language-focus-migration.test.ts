import { readFileSync } from "node:fs";
import { prisma } from "@zoonk/db";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  new URL(
    "../../../../db/src/prisma/migrations/20261205174001_language_focus_from_talk_reason/migration.sql",
    import.meta.url,
  ),
  "utf8",
);

describe("language focus from the talk reason migration", () => {
  it("leans only language goals whose reason is talking toward speaking, and keeps a saved focus", async () => {
    const focuses = await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        "CREATE TEMP TABLE goals (id text, kind text, details jsonb) ON COMMIT DROP",
      );

      await tx.$executeRawUnsafe(`INSERT INTO goals VALUES
        ('talk', 'language', '{"reason": "talk", "targetScore": "B1"}'),
        ('words', 'language', '{"reason": "talk with my partner''s family"}'),
        ('travel', 'language', '{"reason": "travel"}'),
        ('none', 'language', '{}'),
        ('learn', 'learn', '{"reason": "talk"}'),
        ('picked', 'language', '{"reason": "talk", "languageFocus": "balanced"}')`);

      await tx.$executeRawUnsafe(migration);

      return tx.$queryRawUnsafe<{ focus: string | null; id: string }[]>(
        "SELECT id, details->>'languageFocus' AS focus FROM goals ORDER BY id",
      );
    });

    expect(Object.fromEntries(focuses.map(({ focus, id }) => [id, focus]))).toStrictEqual({
      learn: null,
      none: null,
      picked: "balanced",
      talk: "conversation",
      travel: null,
      words: null,
    });
  });
});
