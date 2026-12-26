import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { sofaArrivedTorn } from "../../practice/ready/sofa-arrived-torn";
import { exportCurrentUserData } from "../../users/export-current-user-data";
import { makeTeamsWorld } from "../_test-utils/teams-world";

const TYPED = "I'd call the shop before I promise a day.";

describe("the copy of somebody's data", () => {
  it("has what's theirs at a company, and nothing of the company's or of a colleague's", async () => {
    const world = await makeTeamsWorld({ hasOwnThings: true });
    const { db: client, organizationId, people } = world;
    const { nina, noah } = people;

    const answer = (persona: "nina" | "noah", words: string) =>
      client
        .insert(tables.teamsOwnAnswers)
        .values({
          answer: { text: words },
          id: randomUUID(),
          partId: world.partOf(persona),
          stepId: randomUUID(),
          userId: people[persona].userId,
        })
        .returning()
        .then(foundRow);

    await answer("nina", TYPED);
    await answer("noah", "Noah's own words");

    // Whoever left keeps what's theirs in the copy until it's deleted, 30 days later.
    await client
      .update(tables.teamsPeople)
      .set({ lawGroups: ["germany-under-18"], leftOn: new Date() })
      .where(eq(tables.teamsPeople.id, nina.id));

    mockSession(nina.userId);
    const data = await exportCurrentUserData();
    const [company] = data?.companies ?? [];
    const words = JSON.stringify(data?.companies);

    expect(data?.companies).toHaveLength(1);
    expect(company?.company).toBe("Finch Home");

    expect(company?.answers.flatMap(({ answers }) => answers)).toMatchObject([
      { answer: { text: TYPED } },
    ]);

    expect(company?.practices.flatMap(({ lines }) => lines)).toContainEqual({
      side: "person",
      words: "When do you need it by?",
    });

    expect(company?.sent.flatMap(({ notes }) => notes.map((note) => note.words))).toStrictEqual([
      "Do we still do this by email?",
      "It's the paper tape now.",
    ]);

    expect(company?.sent.flatMap(({ askedByLaw }) => askedByLaw)).toStrictEqual([
      "People under 18",
    ]);

    expect(company?.sent.flatMap(({ shown }) => shown)).not.toStrictEqual([]);

    const lessons = await db.query.lessons.findMany({ where: { organizationId } });

    const hidden = [
      "Noah's own words",
      "By phone, since March.",
      ...sofaArrivedTorn.page.secrets.map(({ hides }) => hides),
      ...lessons.map(({ title }) => title),
      noah.id,
      noah.userId,
      "Noah Fischer",
      "Maya Torres",
    ];

    expect(hidden.filter((one) => words.includes(one))).toStrictEqual([]);
  });
});
