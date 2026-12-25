import { randomUUID } from "node:crypto";
import { type SortedNeed, sortTeamNeed } from "@zoonk/ai/tasks/teams/sort-team-need";
import { db, tables } from "@zoonk/db";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { makeTeamsWorld } from "../_test-utils/teams-world";
import { sortNeed } from "./sort-need";

const A_DAY = 100;

const SORTED: SortedNeed = {
  chapters: [],
  conversation: null,
  language: null,
  law: null,
  lessons: [],
  title: "Packing glass",
  way: "own",
};

describe(sortNeed, () => {
  it("asks the model for the last sentence of somebody's day once, however many are sent together", async () => {
    vi.mocked(sortTeamNeed).mockResolvedValue({ data: SORTED } as Awaited<
      ReturnType<typeof sortTeamNeed>
    >);

    const world = await makeTeamsWorld();

    await db
      .insert(tables.verifications)
      .values(
        Array.from({ length: A_DAY - 1 }, () => ({
          expiresAt: new Date(Date.now() + MS_PER_HOUR),
          identifier: `teams-sentences:${world.people.maya.userId}`,
          value: randomUUID(),
        })),
      );

    const ask = () =>
      sortNeed({ company: world.address, input: { hasDocuments: true, words: "Pack glass well" } });

    const answers = await world.as("maya", () => Promise.all([ask(), ask(), ask()]));

    expect(answers.map(({ status }) => status).toSorted()).toStrictEqual([
      "ready",
      "refused",
      "refused",
    ]);

    expect(sortTeamNeed).toHaveBeenCalledOnce();
  });
});
