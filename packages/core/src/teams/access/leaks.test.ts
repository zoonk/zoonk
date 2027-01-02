import { db, foundRow, tables } from "@zoonk/db";
import { relations } from "@zoonk/db/tables/relations";
import {
  TEAMS_COMPANY_TABLES,
  TEAMS_OWN_TABLES,
  isTeamsCompanyTable,
} from "@zoonk/db/teams-tables";
import { chunk } from "@zoonk/utils/chunk";
import { describe, expect, it, vi } from "vitest";
import { signUploadPlaces } from "../../_test-utils/blob-uploads";
import { TEAMS_CAPABILITIES } from "../_test-utils/capabilities";
import { TEAMS_CASES } from "../_test-utils/capability-cases";
import { TEAMS_COLUMNS } from "../_test-utils/columns";
import { drawLibrary } from "../_test-utils/full/fill-pictures";
import { startPaying } from "../_test-utils/paying-team";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { type Nina, playNina, readCompany, withoutWhich } from "../_test-utils/two-ninas";
import { COMPANY_SEES } from "../what-company-sees";
import { companyDb } from "./company-db";
import { runTeamsCapability } from "./run-teams-capability";

// Zoonk's own courses are one set for the whole database, and other files write them while two companies are compared
// here. They say nothing of anybody, so these two read a set nobody writes.
vi.mock("../zoonk-company", () => ({ ZOONK_TEAMS_SLUG: "teams-nobody" }));

function relationsOf(name: string): string[] {
  const table = Object.entries(relations).find(([one]) => one === name)?.[1];

  return Object.values<{ targetTableName: string }>(table?.relations ?? {}).map(
    ({ targetTableName }) => targetTableName,
  );
}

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

/** Each read is a transaction, and all of them at once wait on each other past its limit on a busy machine. */
const READS_AT_ONCE = 6;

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

  const seen = await chunk(reads, READS_AT_ONCE).reduce<Promise<Answers>>(async (earlier, some) => {
    const before = await earlier;
    const answers = await Promise.all(some.map((capability) => ask(capability)));
    return [...before, ...answers.flat()];
  }, Promise.resolve([]));

  const changed = await changes.reduce<Promise<Answers>>(
    async (earlier, capability) => [...(await earlier), ...(await ask(capability))],
    Promise.resolve([]),
  );

  return Object.fromEntries([...seen, ...changed]);
}

describe("what a company can't learn about somebody", () => {
  it("has no relation that leads from its tables to an account or to anybody's own", () => {
    const forbidden = new Set<string>(["members", "organizations", "users", ...TEAMS_OWN_TABLES]);

    const leaks = TEAMS_COMPANY_TABLES.flatMap((table) =>
      reachableFrom([table])
        .filter((name) => forbidden.has(name) || !isTeamsCompanyTable(name))
        .map((name) => `${table} → ${name}`),
    );

    expect(TEAMS_COMPANY_TABLES.length).toBeGreaterThan(20);
    expect(leaks).toStrictEqual([]);
  });

  it("has a column for each line it was promised, and none that shows another", () => {
    const lines = Object.values(TEAMS_COLUMNS).flatMap((columns) => Object.values(columns));

    expect(new Set(lines)).toStrictEqual(new Set([...COMPANY_SEES, "internal"]));
  });

  it("gets the same, word for word, of somebody perfect and somebody awful", async () => {
    signUploadPlaces();
    // Everybody's, and another file could draw them while the two are compared.
    await drawLibrary();
    const [perfect, awful] = await Promise.all([playCompany("perfect"), playCompany("awful")]);
    const [ofPerfect, ofAwful] = await Promise.all([askEverything(perfect), askEverything(awful)]);

    const [rowsOfPerfect, rowsOfAwful] = await Promise.all([
      readCompany(perfect),
      readCompany(awful),
    ]);

    expect(withoutWhich(awful, ofAwful)).toBe(withoutWhich(perfect, ofPerfect));
    expect(rowsOfAwful).toStrictEqual(rowsOfPerfect);
  }, 60_000);

  it("isn't told who wrote a note whose name was left off", async () => {
    const world = await makeTeamsWorld();

    const { id } = foundRow(
      await world.db
        .insert(tables.teamsNotes)
        .values({
          fromId: world.people.nina.id,
          kind: "wrong",
          showsName: false,
          trainingId: world.refunds.trainingId,
          words: "We do this by phone",
        })
        .returning(),
    );

    const client = companyDb(db, {
      organizationId: world.organizationId,
      personId: world.people.maya.id,
      reach: { kind: "everyone" },
    });

    const notes = await client.query.teamsNotes.findMany({ where: { id } });

    expect(notes).toHaveLength(1);
    expect(JSON.stringify(notes)).not.toContain(world.people.nina.id);
    expect(() => client.query.teamsPeople.findMany({ with: { notes: true } })).toThrow("teamsNote");
  });
});
