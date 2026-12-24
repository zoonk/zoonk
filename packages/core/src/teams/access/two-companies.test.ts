import { prisma } from "@zoonk/db";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { signUploadPlaces } from "../../_test-utils/blob-uploads";
import { OWN_CAPABILITIES, TEAMS_CAPABILITIES } from "../_test-utils/capabilities";
import { TEAMS_CASES } from "../_test-utils/capability-cases";
import { OWN_CASES } from "../_test-utils/own-cases";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { readCompany } from "../_test-utils/two-ninas";
import { getMyCompanies } from "../company/my-companies";
import { runOwnCapability } from "./run-own-capability";
import { runTeamsCapability } from "./run-teams-capability";

/** Written into the first company's names and titles alone, so any answer that has it came from there. */
const MARK = "Quartz";

/** The company stays open, since a closed one refuses everything after it. */
const CLOSES = "markClosed";

/** One after another, since each may change what the next one reads. */
async function askAll<Asked extends { name: string }>(
  all: readonly Asked[],
  ask: (asked: Asked) => Promise<{ status: string }>,
): Promise<Record<string, string>> {
  return all.reduce<Promise<Record<string, string>>>(async (earlier, asked) => {
    const answers = await earlier;
    return { ...answers, [asked.name]: JSON.stringify(await ask(asked)) };
  }, Promise.resolve({}));
}

/** Nina learns at the first company and owns the second, with one account and both open. */
describe("somebody at two companies", () => {
  let learns: TeamsWorld;
  let owns: TeamsWorld;

  beforeAll(async () => {
    [learns, owns] = await Promise.all([
      makeTeamsWorld({ hasOwnThings: true }),
      makeTeamsWorld({ hasOwnThings: true }),
    ]);

    await learns.db.teamsPerson.updateMany({ data: { place: MARK }, where: {} });
    await learns.db.teamsTraining.updateMany({ data: { title: MARK }, where: {} });
    await learns.db.teamsSituation.updateMany({ data: { title: MARK }, where: {} });
    await learns.db.teamsNote.updateMany({ data: { words: MARK }, where: {} });

    await prisma.organization.update({
      data: { name: MARK },
      where: { id: learns.organizationId },
    });

    const { db, people } = owns;
    await db.teamsPerson.updateMany({ data: { userId: null }, where: { id: people.nina.id } });

    await db.teamsPerson.updateMany({
      data: { userId: learns.people.nina.userId },
      where: { id: people.victor.id },
    });
  }, 60_000);

  // Every mock starts over with each test.
  beforeEach(() => {
    signUploadPlaces();
  });

  it("is what each company made them", async () => {
    const mine = await learns.as("nina", () => getMyCompanies());

    const roles = new Map(mine?.companies.map(({ address, role }) => [address, role]));

    expect(roles).toStrictEqual(
      new Map([
        [learns.address, "learns"],
        [owns.address, "owns"],
      ]),
    );
  });

  it("runs nothing at one for owning the other", async () => {
    // What anybody there may ask answers by itself whose it is: the permission test holds it.
    const byRole = TEAMS_CAPABILITIES.filter(({ needs }) => needs !== "works");

    const answers = await learns.as("nina", () =>
      askAll(byRole, (capability) =>
        runTeamsCapability({
          capability,
          company: learns.address,
          sent: TEAMS_CASES[capability.name]?.input(learns) ?? {},
        }),
      ),
    );

    expect(new Set(Object.values(answers))).toStrictEqual(
      new Set([JSON.stringify({ status: "forbidden" })]),
    );
  }, 60_000);

  it("sees and changes nothing of one from the other, with its own ids in hand", async () => {
    const before = await readCompany(learns);

    const asked = await learns.as("nina", async () => [
      await askAll(
        TEAMS_CAPABILITIES.filter(({ name }) => name !== CLOSES),
        (capability) =>
          runTeamsCapability({
            capability,
            company: owns.address,
            sent: TEAMS_CASES[capability.name]?.input(learns) ?? {},
          }),
      ),
      await askAll(OWN_CAPABILITIES, (capability) =>
        runOwnCapability({
          capability,
          company: owns.address,
          sent: OWN_CASES[capability.name]?.input(learns, "nina") ?? {},
        }),
      ),
    ]);

    const told = asked.flatMap((answers) =>
      Object.entries(answers).flatMap(([name, said]) => (said.includes(MARK) ? [name] : [])),
    );

    expect(told).toStrictEqual([]);

    const theirs = OWN_CAPABILITIES.filter(({ name }) => OWN_CASES[name]?.isAboutTheirs);
    const opened = theirs.filter(({ name }) => !asked[1]?.[name]?.includes('"notFound"'));

    expect(opened.map(({ name }) => name)).toStrictEqual([]);

    await expect(readCompany(learns)).resolves.toStrictEqual(before);
  }, 90_000);
});
