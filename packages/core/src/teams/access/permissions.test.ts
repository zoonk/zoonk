import { randomUUID } from "node:crypto";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { signUploadPlaces } from "../../_test-utils/blob-uploads";
import { OWN_CAPABILITIES, TEAMS_CAPABILITIES } from "../_test-utils/capabilities";
import { TEAMS_CASES } from "../_test-utils/capability-cases";
import { OWN_CASES } from "../_test-utils/own-cases";
import { signedInAs } from "../_test-utils/sign-in";
import {
  PERSONAS,
  type Persona,
  type TeamsWorld,
  makeTeamsWorld,
} from "../_test-utils/teams-world";
import { runOwnCapability } from "./run-own-capability";
import { runTeamsCapability } from "./run-teams-capability";
import { type Outcome } from "./teams-answer";

/** A refusal is an answer too: only somebody who got in hears it. */
const GOT_IN = new Set<Outcome["status"]>(["ready", "refused"]);

/** One person at a time, since a change may touch the same row for each. */
async function whoGetsIn(ask: (persona: Persona) => Promise<Outcome>): Promise<Persona[]> {
  const answers = await PERSONAS.reduce<Promise<[Persona, Outcome][]>>(
    async (earlier, persona) => [...(await earlier), [persona, await ask(persona)]],
    Promise.resolve([]),
  );

  expect(answers.filter(([, { status }]) => status === "invalid")).toStrictEqual([]);

  return answers.filter(([, { status }]) => GOT_IN.has(status)).map(([persona]) => persona);
}

const OUTSIDE: ReadonlySet<Persona> = new Set(["former", "waiting"]);
const WORKS_THERE = PERSONAS.filter((persona) => !OUTSIDE.has(persona));

describe("who can do what at a company", () => {
  let world: TeamsWorld;
  let stranger: TeamsWorld;

  beforeAll(async () => {
    [world, stranger] = await Promise.all([
      makeTeamsWorld({ hasOwnThings: true }),
      makeTeamsWorld({ hasOwnThings: true }),
    ]);
  });

  // Every mock starts over with each test.
  beforeEach(() => {
    signUploadPlaces();
  });

  it("has one name and one case for each capability", () => {
    const names = [...TEAMS_CAPABILITIES, ...OWN_CAPABILITIES].map(({ name }) => name);

    expect(new Set(names).size).toBe(names.length);

    expect(Object.keys({ ...TEAMS_CASES, ...OWN_CASES }).toSorted()).toStrictEqual(
      names.toSorted(),
    );
  });

  it("has a case about another team wherever whoever leads one gets in", () => {
    const forgotten = TEAMS_CAPABILITIES.filter(({ name, reach }) => {
      const test = TEAMS_CASES[name];
      return reach === "people" && test?.can.includes("leo") && !test.elsewhere;
    });

    expect(forgotten.map(({ name }) => name)).toStrictEqual([]);
  });

  describe.each(TEAMS_CAPABILITIES.map((capability) => ({ capability, name: capability.name })))(
    "$name",
    ({ capability, name }) => {
      const test = TEAMS_CASES[name];

      if (!test) {
        throw new Error(`${name} has no case in capability-cases.ts`);
      }

      const ask = (persona: Persona, sent: unknown, company = world) =>
        world.as(persona, () =>
          runTeamsCapability({ capability, company: company.organizationId, sent }),
        );

      it("is open to its own people and nobody else", async () => {
        await expect(
          whoGetsIn((persona) => ask(persona, test.input(world))),
        ).resolves.toStrictEqual(PERSONAS.filter((persona) => test.can.includes(persona)));
      });

      it("never reaches another company, whose id it answers like an invented one", async () => {
        const answers = await Promise.all([
          ask("victor", test.input(stranger), stranger),
          world.as("victor", () =>
            runTeamsCapability({ capability, company: randomUUID(), sent: test.input(world) }),
          ),
        ]);

        expect(answers).toStrictEqual([{ status: "notFound" }, { status: "notFound" }]);
      });

      it("asks somebody signed out to sign in, and knows nobody from outside", async () => {
        const user = await userFixture();

        const answers = await Promise.all(
          [null, user.id].map((userId) =>
            signedInAs(userId, () =>
              runTeamsCapability({ capability, company: world.address, sent: test.input(world) }),
            ),
          ),
        );

        expect(answers).toStrictEqual([{ status: "unauthorized" }, { status: "notFound" }]);
      });

      it.runIf(test.elsewhere)("shows whoever leads a team nothing of another", async () => {
        const answer = await ask("leo", test.elsewhere?.(world));
        const said = JSON.stringify(answer);

        expect(
          ["Carla Mendes", "Elena Petrova"].filter((other) => said.includes(other)),
        ).toStrictEqual([]);
      });
    },
  );

  describe.each(OWN_CAPABILITIES.map((capability) => ({ capability, name: capability.name })))(
    "$name",
    ({ capability, name }) => {
      const test = OWN_CASES[name];

      if (!test) {
        throw new Error(`${name} has no case in own-cases.ts`);
      }

      const run = (sent: unknown, company = world.address) =>
        runOwnCapability({ capability, company, sent });

      it("is for everybody who works there, about themselves", async () => {
        const about = test.isAboutTheirs
          ? WORKS_THERE.filter((persona) => world.refunds.workOf(persona))
          : WORKS_THERE;

        const sent = (persona: Persona) =>
          test.input(world, about.includes(persona) ? persona : "nina");

        await expect(
          whoGetsIn((persona) => world.as(persona, () => run(sent(persona)))),
        ).resolves.toStrictEqual(about);
      });

      it.runIf(test.isAboutTheirs)("answers a colleague's as if it weren't there", async () => {
        await expect(
          world.as("marcus", () => run(test.input(world, "nina"))),
        ).resolves.toStrictEqual({ status: "notFound" });

        await expect(world.as("maya", () => run(test.input(world, "nina")))).resolves.toStrictEqual(
          { status: "notFound" },
        );
      });

      it("closes the minute somebody leaves, and never opens at another company", async () => {
        const sent = test.input(world, "nina");

        await expect(world.as("former", () => run(sent))).resolves.toStrictEqual({
          status: "notFound",
        });

        await expect(world.as("nina", () => run(sent, stranger.address))).resolves.toStrictEqual({
          status: "notFound",
        });
      });
    },
  );
});
