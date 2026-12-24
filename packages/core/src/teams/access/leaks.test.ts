import { prisma } from "@zoonk/db";
import { databaseSchema } from "@zoonk/db/schema";
import {
  TEAMS_COMPANY_MODELS,
  TEAMS_OWN_MODELS,
  isTeamsCompanyModel,
} from "@zoonk/db/teams-models";
import { describe, expect, it } from "vitest";
import { signUploadPlaces } from "../../_test-utils/blob-uploads";
import { TEAMS_CASES } from "../_test-utils/capability-cases";
import { startPaying } from "../_test-utils/paying-team";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { type Nina, playNina, readCompany, withoutWhich } from "../_test-utils/two-ninas";
import { TEAMS_CAPABILITIES } from "../capabilities";
import { COMPANY_SEES } from "../what-company-sees";
import { TEAMS_COLUMNS } from "./columns";
import { companyDb } from "./company-db";
import { runTeamsCapability } from "./run-teams-capability";

function relationsOf(name: string): string[] {
  const fields = databaseSchema.models.find((model) => model.name === name)?.fields ?? [];
  return fields.filter(({ kind }) => kind === "object").map(({ type }) => type);
}

/** Every table a query on this one could reach, through as many relations as it takes. */
function reachableFrom(names: readonly string[]): string[] {
  const wider = [...new Set([...names, ...names.flatMap((name) => relationsOf(name))])];
  return wider.length === names.length ? wider : reachableFrom(wider);
}

async function playCompany(nina: Nina): Promise<TeamsWorld> {
  const world = await makeTeamsWorld({ hasOwnThings: true, isPaid: false });
  await startPaying(world);
  await playNina(world, nina);
  return world;
}

type Answers = [string, unknown][];

/** Each capability as whoever may see the most and as whoever leads her. */
async function askEverything(world: TeamsWorld): Promise<Record<string, unknown>> {
  const ask = async (capability: (typeof TEAMS_CAPABILITIES)[number]): Promise<Answers> => {
    const sent = TEAMS_CASES[capability.name]?.input(world);
    const run = () => runTeamsCapability({ capability, company: world.address, sent });

    return [
      [`${capability.name} by Victor`, await world.as("victor", run)],
      [`${capability.name} by Leo`, await world.as("leo", run)],
    ];
  };

  const reads = TEAMS_CAPABILITIES.filter(({ kind }) => kind === "read");
  const changes = TEAMS_CAPABILITIES.filter(({ kind }) => kind === "change");
  const seen = await Promise.all(reads.map((capability) => ask(capability)));

  // One after the other, since a change may touch what the next one reads.
  const changed = await changes.reduce<Promise<Answers>>(
    async (earlier, capability) => [...(await earlier), ...(await ask(capability))],
    Promise.resolve([]),
  );

  return Object.fromEntries([...seen.flat(), ...changed]);
}

describe("what a company can't learn about somebody", () => {
  it("has no relation that leads from its tables to an account or to anybody's own", () => {
    const forbidden = new Set<string>(["Member", "Organization", "User", ...TEAMS_OWN_MODELS]);

    const leaks = TEAMS_COMPANY_MODELS.flatMap((model) =>
      reachableFrom([model])
        .filter((name) => forbidden.has(name) || !isTeamsCompanyModel(name))
        .map((name) => `${model} → ${name}`),
    );

    expect(TEAMS_COMPANY_MODELS.length).toBeGreaterThan(20);
    expect(leaks).toStrictEqual([]);
  });

  it("has a column for each line it was promised, and none that shows another", () => {
    const lines = Object.values(TEAMS_COLUMNS).flatMap((columns) => Object.values(columns));

    expect(new Set(lines)).toStrictEqual(new Set([...COMPANY_SEES, "internal"]));
  });

  it.each(Array.from({ length: 40 }, (_, index) => index))("gets the same, word for word, of somebody perfect and somebody awful, %i", async () => {
    signUploadPlaces();
    const [perfect, awful] = await Promise.all([playCompany("perfect"), playCompany("awful")]);
    const [ofPerfect, ofAwful] = await Promise.all([askEverything(perfect), askEverything(awful)]);

    const [rowsOfPerfect, rowsOfAwful] = await Promise.all([
      readCompany(perfect),
      readCompany(awful),
    ]);

    expect(withoutWhich(awful, ofAwful)).toBe(withoutWhich(perfect, ofPerfect));
    expect(rowsOfAwful).toStrictEqual(rowsOfPerfect);
  });

  it("isn't told who wrote a note whose name was left off", async () => {
    const world = await makeTeamsWorld();

    const { id } = await world.db.teamsNote.create({
      data: {
        fromId: world.people.nina.id,
        kind: "wrong",
        showsName: false,
        trainingId: world.refunds.trainingId,
        words: "We do this by phone",
      },
    });

    const db = companyDb(prisma, {
      organizationId: world.organizationId,
      personId: world.people.maya.id,
      reach: { kind: "everyone" },
    });

    const notes = await db.teamsNote.findMany({ where: { id } });

    expect(notes).toHaveLength(1);
    expect(JSON.stringify(notes)).not.toContain(world.people.nina.id);
    expect(() => db.teamsPerson.findMany({ include: { notes: true } })).toThrow("teamsNote");
  });
});
