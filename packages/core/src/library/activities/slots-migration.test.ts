import { readFile } from "node:fs/promises";
import { prisma } from "@zoonk/db";
import { explained } from "@zoonk/testing/fixtures/activity-contents/activity-checks";
import { describe, expect, it } from "vitest";
import { checkActivityAnswer } from "./activity-answers";
import { activityContentSchema } from "./activity-templates";

const argument = {
  check: explained(
    "“Too rash, too unadvised, too sudden” names the speed, and Juliet saying it herself ties the quote to the claim.",
  ),
  fields: {
    claim: "Romeo's love is impulsive.",
    evidence: [
      {
        citation: "Act 2, Scene 2",
        id: "e1",
        isStrong: true,
        quote: "It is too rash, too unadvised, too sudden.",
        why: "It names the speed.",
      },
      {
        citation: "Act 1, Scene 1",
        id: "e2",
        isStrong: false,
        quote: "O brawling love!",
        why: "It is about Rosaline.",
      },
    ],
    reasoning: [
      {
        id: "r1",
        isStrong: true,
        text: "Juliet herself sees the rush.",
        why: "It ties the quote to the claim.",
      },
      {
        id: "r2",
        isStrong: false,
        text: "Love is common in plays.",
        why: "It says nothing about Romeo.",
      },
    ],
  },
  prompt: "Build the argument.",
  template: "argumentBuilder",
};

describe("argument migration", () => {
  it("keeps an old argument playable with its original selections, quote and citation", async () => {
    const migration = await readFile(
      new URL(
        "../../../../db/src/prisma/migrations/20261218053835_migrate_argument_steps_to_slots/migration.sql",
        import.meta.url,
      ),
      "utf8",
    );

    const reused = structuredClone(argument);
    reused.fields.reasoning[0]!.id = "e1";

    const [row, second] = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`CREATE TEMP TABLE library_steps (kind text,content jsonb) ON COMMIT DROP`;
      await tx.$executeRaw`INSERT INTO library_steps VALUES ('activity',${JSON.stringify(argument)}::jsonb),('activity',${JSON.stringify(reused)}::jsonb)`;
      await tx.$executeRawUnsafe(migration);

      return tx.$queryRaw<
        { content: unknown }[]
      >`SELECT content FROM library_steps ORDER BY content #>> '{fields,slots,1,cards,0,id}' = 'r1' DESC`;
    });

    const content = activityContentSchema.parse(row?.content);
    const remapped = activityContentSchema.parse(second?.content);

    expect(remapped).toMatchObject({
      fields: { slots: [{}, { cards: [{ id: expect.not.stringMatching(/^e1$/u) }, {}] }] },
    });

    expect(content).toMatchObject({
      check: argument.check,
      fields: {
        lead: argument.fields.claim,
        slots: [
          { cards: [{ citation: "Act 2, Scene 2", text: argument.fields.evidence[0]?.quote }, {}] },
          {},
        ],
      },
      template: "slots",
    });

    expect(checkActivityAnswer(content, { ids: ["e1", "r1"], kind: "selection" })).toBe(true);
    expect(checkActivityAnswer(content, { ids: ["e1", "r2"], kind: "selection" })).toBe(false);
  });
});
