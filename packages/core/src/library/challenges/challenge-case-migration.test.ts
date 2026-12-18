import { readFileSync } from "node:fs";
import { prisma } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { toChoicesOfCase } from "../../_test-utils/case-choices";
import { type ChallengeGraph, toChapterCase } from "./challenge-case";
import oldWalk from "./golden/old-walk.json";

const MIGRATION = new URL(
  "../../../../db/src/prisma/migrations/20261218090048_convert_challenges_to_cases/migration.sql",
  import.meta.url,
);

const recorded = oldWalk as unknown as Record<
  string,
  { input: ChallengeGraph; paths: { choiceIds: string[] }[] }
>;

/** The migration's own session functions, so this test runs the exact SQL production runs. */
const functions = readFileSync(MIGRATION, "utf8").match(/CREATE FUNCTION[\s\S]*?\$\$;/gu) ?? [];

describe("the stored-step migration", () => {
  it("converts every challenge and saved path exactly as the code does", async () => {
    expect(functions).toHaveLength(4);

    const results = await prisma.$transaction(
      async (tx) => {
        await functions.reduce<Promise<unknown>>(
          (previous, statement) => previous.then(() => tx.$executeRawUnsafe(statement)),
          Promise.resolve(),
        );

        return Promise.all(
          Object.entries(recorded).map(async ([name, { input, paths }]) => {
            const [row] = await tx.$queryRawUnsafe<{ choices: unknown; value: unknown }[]>(
              `SELECT pg_temp.challenge_to_case($1::jsonb) AS value, (
                SELECT jsonb_agg(pg_temp.challenge_choices($1::jsonb, ids) ORDER BY position)
                FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY AS paths(ids, position)
              ) AS choices`,
              JSON.stringify(input),
              JSON.stringify(paths.map((path) => path.choiceIds)),
            );

            return { input, name, paths, row };
          }),
        );
      },
      { timeout: 60_000 },
    );

    const expected = results.map(({ input, name, paths }) => {
      const value = toChapterCase(input);

      return { choices: paths.map((path) => toChoicesOfCase(value, path.choiceIds)), name, value };
    });

    expect(
      results.map(({ name, row }) => ({ choices: row?.choices, name, value: row?.value })),
    ).toStrictEqual(expected);
  });
});
