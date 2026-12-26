import { tables } from "@zoonk/db";
import { beforeEach, describe, expect, it } from "vitest";
import { signUploadPlaces } from "../../_test-utils/blob-uploads";
import { OWN_CAPABILITIES, TEAMS_CAPABILITIES } from "../_test-utils/capabilities";
import { TEAMS_CASES } from "../_test-utils/capability-cases";
import { OWN_CASES } from "../_test-utils/own-cases";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { readCompany } from "../_test-utils/two-ninas";
import { runOwnCapability } from "./run-own-capability";
import { runTeamsCapability } from "./run-teams-capability";

/** One more each time, and nobody but whoever pressed has it until they send or give it. */
const MAKES_ANOTHER = new Set([
  "makeInspectorLink",
  "makeJoinLink",
  "makePath",
  "makeSentSituation",
  "startPastTraining",
  "startPeopleList",
  // With a colleague, each time with a new code.
  "startPractice",
]);

/** The company stays open, since a closed one refuses everything after it. */
const CLOSES = "markClosed";

type Press = { name: string; press: () => Promise<{ status: string }> };

function listPresses(world: TeamsWorld): Press[] {
  const company = world.address;

  return [
    ...TEAMS_CAPABILITIES.map((capability) => {
      const { can, input } = TEAMS_CASES[capability.name] ?? {};
      const sent = input?.(world) ?? {};
      const press = () => runTeamsCapability({ capability, company, sent });
      return { capability, press: () => world.as(can?.[0] ?? "maya", press) };
    }),
    ...OWN_CAPABILITIES.map((capability) => {
      const sent = OWN_CASES[capability.name]?.input(world, "nina") ?? {};
      const press = () => runOwnCapability({ capability, company, sent });
      return { capability, press: () => world.as("nina", press) };
    }),
  ]
    .filter(({ capability: { kind, name } }) => kind === "change" && name !== CLOSES)
    .map(({ capability: { name }, press }) => ({ name, press }));
}

async function countRows(world: TeamsWorld): Promise<string> {
  const { teamsHistories: _told, ...others } = await readCompany(world);
  const practices = await world.db.$count(tables.practiceRuns);

  return JSON.stringify([
    practices,
    ...Object.entries(others).map(([name, rows]) => [name, rows.length]),
  ]);
}

describe("a press that's sent again, as after an answer that got lost", () => {
  beforeEach(() => {
    signUploadPlaces();
  });

  it("leaves what the first one did and nothing more", async () => {
    const world = await makeTeamsWorld({ hasOwnThings: true });

    const more = await listPresses(world).reduce<Promise<string[]>>(
      async (earlier, { name, press }) => {
        const found = await earlier;
        const { status } = await press();

        if (status !== "ready") {
          return found;
        }

        const once = await countRows(world);
        await press();
        return (await countRows(world)) === once ? found : [...found, name];
      },
      Promise.resolve([]),
    );

    expect(
      new Set(more),
      "The same press sent twice added rows twice. Find what the first one made, by an id the browser keeps (`useRequestId`) or by what it says.",
    ).toStrictEqual(MAKES_ANOTHER);
  }, 90_000);
});
