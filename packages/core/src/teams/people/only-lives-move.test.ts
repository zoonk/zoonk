import { asc, db, matching, tables } from "@zoonk/db";
import { beforeEach, describe, expect, it } from "vitest";
import { signUploadPlaces } from "../../_test-utils/blob-uploads";
import { LIVED } from "../_test-utils/life/lived";
import { CHANGES } from "../_test-utils/operations";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";

const lived = new Set(Object.values(LIVED).flat());
// What it puts right is the email itself, of somebody who never logged in.
const others = CHANGES.filter(({ name }) => !lived.has(name) && name !== "changeEmail");

/** Everybody's place with the days said of it, and all that says who pays and until when. */
async function readFacts({ db: client, organizationId }: TeamsWorld) {
  const [people, stays, company, contracts, periods, cards] = await Promise.all([
    client.query.teamsPeople.findMany({
      columns: {
        approvedAt: true,
        email: true,
        firstDay: true,
        id: true,
        leavesOn: true,
        leftOn: true,
        role: true,
        roleSince: true,
        userId: true,
      },
      orderBy: { id: "asc" },
    }),
    client.query.teamsStays.findMany({ orderBy: { id: "asc" } }),
    client.query.teamsCompanies.findFirst({
      columns: { closedAt: true, closings: true, currency: true, timeZone: true },
    }),
    db.query.organizationContracts.findMany({
      orderBy: { id: "asc" },
      where: { organizationId },
      with: { payments: true },
    }),
    db.query.brandPeriods.findMany({
      columns: { billedAt: true, closedAt: true, endsAt: true, id: true, pauses: true },
      orderBy: { id: "asc" },
      where: { organizationId },
    }),
    db.query.subscriptions.findMany({
      orderBy: (row) => [asc(row.id)],
      where: { referenceId: organizationId },
    }),
  ]);

  // The month of a plan opens by itself, with nothing on it.
  const said = periods.filter(
    ({ billedAt, closedAt, pauses }) => billedAt !== null || closedAt !== null || pauses.length > 0,
  );

  return { cards, company, contracts, people, periods: said, stays };
}

describe("a change the random company never makes", () => {
  beforeEach(() => {
    signUploadPlaces();
  });

  it.each(others)("moves nobody and no plan: $name", async ({ ask, by, chosen }) => {
    const world = await makeTeamsWorld({ hasOwnThings: true, isPaid: chosen.isPaid ?? true });

    await world.db
      .update(tables.teamsPeople)
      .set({ firstDay: new Date("2099-01-05"), leavesOn: new Date("2099-01-08") })
      .where(matching.teamsPeople({ role: { ne: "owns" } }));

    const as = chosen.as ?? by;
    const sent = await chosen.input(world, as);
    const before = await readFacts(world);

    await expect(ask(world, as, sent)).resolves.toMatchObject({ status: "ready" });
    await expect(readFacts(world)).resolves.toStrictEqual(before);
  });
});
