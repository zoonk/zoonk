import { matching, tables } from "@zoonk/db";
import { beforeEach, describe, expect, it } from "vitest";
import { ask, get } from "../../teams/_test-utils/ask-teams";
import { innerOwn } from "../../teams/_test-utils/capabilities";
import { SAID_ID } from "../../teams/_test-utils/practice-world";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../../teams/_test-utils/teams-world";
import { seePractice } from "../see-practice";

const WORDS = "By Saturday, please.";

describe("what the other person was given to say on a call", () => {
  let world: TeamsWorld;
  let runId: string;

  beforeEach(async () => {
    world = await makeTeamsWorld({ hasOwnThings: true });
    runId = world.practice.phoneRunOf("nina");

    // The browser went away before it said what it heard.
    await world.db
      .delete(tables.practiceLines)
      .where(matching.practiceLines({ position: 2, runId }));
  });

  const keep = (as: Persona, requestId = SAID_ID) =>
    ask(world, {
      as,
      capability: innerOwn("keepGivenWords"),
      sent: { requestId, runId, words: WORDS },
    });

  const listLines = async () => {
    const { lines } = await get(world, { as: "nina", capability: seePractice, sent: { runId } });
    return lines.map(({ side, words }) => ({ side, words }));
  };

  it("is kept once after what they answered, for whoever was on it to read", async () => {
    await expect(keep("nina")).resolves.toStrictEqual({ data: { isKept: true }, status: "ready" });
    await expect(keep("nina")).resolves.toStrictEqual({ data: { isKept: false }, status: "ready" });

    const lines = await listLines();

    expect(lines.slice(1)).toStrictEqual([
      { side: "person", words: "When do you need it by?" },
      { side: "other", words: WORDS },
    ]);
  });

  it("is nobody else's to write, whoever runs the company included", async () => {
    const others = await Promise.all(
      (["marcus", "leo", "maya", "victor"] as const).map((as) => keep(as)),
    );

    expect(others).toStrictEqual(others.map(() => ({ status: "notFound" })));
    await expect(listLines()).resolves.toHaveLength(2);
  });
});
