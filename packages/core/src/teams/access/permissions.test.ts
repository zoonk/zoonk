import { randomUUID } from "node:crypto";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { signUploadPlaces } from "../../_test-utils/blob-uploads";
import { OWN_CAPABILITIES, TEAMS_CAPABILITIES, innerOwn } from "../_test-utils/capabilities";
import { TEAMS_CASES } from "../_test-utils/capability-cases";
import { OWN_CASES } from "../_test-utils/own-cases";
import { type Secret, hideSecrets, markOtherCompany } from "../_test-utils/secrets";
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

const secrets: Secret[] = [];

/** What an answer says of somebody else that nobody promised to tell this person. */
function listLeaks(persona: Persona, answer: Outcome): string[] {
  const said = JSON.stringify(answer);

  return secrets
    .filter(
      ({ hears, of, text }) => of !== persona && !hears.includes(persona) && said.includes(text),
    )
    .map(({ what }) => `${persona} hears ${what}`);
}

async function listHeard(
  world: TeamsWorld,
  { name, persona }: { name: string; persona: Persona },
): Promise<string[]> {
  const company = world.address;
  const sent = { ...TEAMS_CASES, ...OWN_CASES }[name]?.input(world, persona);
  const capability = TEAMS_CAPABILITIES.find((one) => one.name === name);

  const answer = await world.as(persona, () =>
    capability
      ? runTeamsCapability({ capability, company, sent })
      : runOwnCapability({ capability: innerOwn(name), company, sent }),
  );

  const said = JSON.stringify(answer);
  return secrets.filter(({ text }) => said.includes(text)).map(({ what }) => what);
}

async function whoGetsIn(ask: (persona: Persona) => Promise<Outcome>): Promise<Persona[]> {
  const answers = await PERSONAS.reduce<Promise<[Persona, Outcome][]>>(
    async (earlier, persona) => [...(await earlier), [persona, await ask(persona)]],
    Promise.resolve([]),
  );

  expect(answers.filter(([, { status }]) => status === "invalid")).toStrictEqual([]);
  expect(answers.flatMap(([persona, answer]) => listLeaks(persona, answer))).toStrictEqual([]);

  return answers.filter(([, { status }]) => GOT_IN.has(status)).map(([persona]) => persona);
}

const OUTSIDE: ReadonlySet<Persona> = new Set(["former", "waiting"]);
const WORKS_THERE = PERSONAS.filter((persona) => !OUTSIDE.has(persona));

describe("who can do what at a company", () => {
  let world: TeamsWorld;
  let stranger: TeamsWorld;

  const tell = (persona: Persona, name: string) => listHeard(world, { name, persona });

  beforeAll(async () => {
    [world, stranger] = await Promise.all([
      makeTeamsWorld({ hasOwnThings: true }),
      makeTeamsWorld({ hasOwnThings: true }),
    ]);

    const hidden = await Promise.all([
      hideSecrets(world, { lead: "leo", of: "nina" }),
      hideSecrets(world, { lead: "elena", of: "carla" }),
      markOtherCompany(stranger),
    ]);

    secrets.push(...hidden.flat());
  }, 60_000);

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

  // Without it, a secret that's hidden where nothing reads would keep every test below green.
  it("tells people what they were promised, and each of them their own", async () => {
    await expect(tell("leo", "listEverythingGiven")).resolves.toStrictEqual([
      "nina's number",
      "nina's task",
    ]);

    await expect(tell("leo", "readRequired")).resolves.toStrictEqual(["nina's excuse"]);
    await expect(tell("leo", "listShownToMe")).resolves.toStrictEqual(["nina's shown"]);

    await expect(tell("elena", "seeQuestionsToMe")).resolves.toStrictEqual([
      "nina's question",
      "carla's question",
    ]);

    await expect(tell("writer", "listNotes")).resolves.toStrictEqual([
      "nina's wrong",
      "carla's wrong",
    ]);

    // Whatever the company wrote about them, they read too.
    await expect(tell("nina", "seeCourse")).resolves.toStrictEqual(["nina's excuse"]);
    await expect(tell("nina", "seeLesson")).resolves.toContain("nina's hour");
    await expect(tell("nina", "listMyPractices")).resolves.toStrictEqual(["nina's own practice"]);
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

        expect([
          ...["Carla Mendes", "Elena Petrova"].filter((other) => said.includes(other)),
          ...listLeaks("leo", answer),
        ]).toStrictEqual([]);

        expect(capability.kind === "change" && answer.status === "ready").toBe(false);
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
