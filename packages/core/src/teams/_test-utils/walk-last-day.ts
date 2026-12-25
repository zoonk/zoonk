import { eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { expect } from "vitest";
import { runTeamsCapability } from "../access/run-teams-capability";
import { changeLastDay } from "../leaving/change-last-day";
import { closeLastDays } from "../today/company-day";
import { deleteAccount } from "./delete-account";
import { FOUND_AFTER, LAST_DAY, type LastDayCase, foundOn, whenOf } from "./last-day-cases";
import { CARD_CENTS, type PlanWorld, makePlanWorld } from "./plan-world";
import { CONTRACT_CENTS } from "./sent-contract";
import { signedInAs } from "./sign-in";

const DAYS_IN_APRIL = 30;
const MORNING = 4.2;
const SAID_ON = 4;

const ROLES = { "a learner": "learns", "a manager": "runs", "another owner": "owns" } as const;

const inApril = (day: number) => `2027-04-${String(day).padStart(2, "0")}`;

/** Its last day, or null when it goes on. The company goes to whoever stays first, and then to who's still there. */
function endsOn(one: LastDayCase): number | null {
  const { event, leaver, stayer } = one;

  if (event === "nothing") {
    return null;
  }

  if (event !== "its owner deletes their account") {
    return whenOf(one).day;
  }

  const isLeaverThere = foundOn(one) <= LAST_DAY;

  if (stayer === "a manager" || (isLeaverThere && leaver === "a manager")) {
    return null;
  }

  // One who owns it already owns it until their day passes, and then nobody does.
  return isLeaverThere && leaver === "another owner" ? LAST_DAY + 1 : foundOn(one);
}

/** Whoever gets the company has no last day anymore. */
const isKept = (one: LastDayCase) =>
  one.event === "its owner deletes their account" &&
  one.leaver === "a manager" &&
  one.stayer !== "a manager" &&
  foundOn(one) <= LAST_DAY;

const count = (people: number) => (people > 1 ? people : 0);

/** Whoever is there on a day counts, whole, and one alone is free. Its owner's place is theirs until it closes. */
function expectedCents(one: LastDayCase): number {
  const price = one.plan === "card" ? CARD_CENTS : CONTRACT_CENTS;
  const after = 1 + Number(one.stayer !== "nobody") + Number(isKept(one));
  const before = 2 + Number(one.stayer !== "nobody");
  const last = endsOn(one);

  const april = Array.from({ length: last ?? DAYS_IN_APRIL }, (_, index) =>
    count(index < LAST_DAY ? before : after),
  ).reduce((sum, people) => sum + people, 0);

  return Math.round((april * price) / DAYS_IN_APRIL) + (last === null ? count(after) * price : 0);
}

async function bring(
  world: PlanWorld,
  { name, role }: { name: string; role: keyof typeof ROLES },
): Promise<void> {
  const { id: userId } = await userFixture({ name });

  await world.db
    .update(tables.teamsPeople)
    .set({ role: ROLES[role], userId })
    .where(eq(tables.teamsPeople.name, name));
}

async function happen(one: LastDayCase, world: PlanWorld): Promise<void> {
  const { event, isLost } = one;

  if (event === "its owner deletes their account") {
    await deleteAccount(world.ownerId, isLost ? "loses what comes after it" : "works");
  } else if (event === "its owner closes it") {
    await world.close();
  } else if (event === "Stripe ends it") {
    const id = String(world.fake.rows.subscriptions[0]?.id);
    await (isLost ? world.fake.client.subscriptions.cancel(id) : world.stopTrying());
  } else if (event === "our team ends it today") {
    // oxlint-disable-next-line vitest/no-standalone-expect -- The table's test calls it.
    await expect(world.endContract("a", inApril(whenOf(one).day))).resolves.toStrictEqual({
      status: "done",
    });
  }
}

/** Somebody's last day passes as something else happens: it asks for the same whichever of our jobs ran by then. */
export async function expectLastDay(
  one: LastDayCase,
  stripe: { client: Record<string, unknown> },
): Promise<void> {
  const { leaver, morning, plan, stayer, timeZone } = one;
  const people = ["Ada", "Kai", ...(stayer === "nobody" ? [] : ["Max"])];
  const world = await makePlanWorld({ people, since: inApril(1), timeZone });
  stripe.client = world.fake.client;
  await bring(world, { name: "Kai", role: leaver });

  if (stayer !== "nobody") {
    await bring(world, { name: "Max", role: stayer });
  }

  await (plan === "card"
    ? world.payByCard()
    : world.agree("a", { from: inApril(1), to: "2027-12-31" }));

  world.at(inApril(SAID_ON));

  const { id: personId } = foundRow(
    await world.db.query.teamsPeople.findFirst({ where: { name: "Kai" } }),
  );

  await expect(
    signedInAs(world.ownerId, () =>
      runTeamsCapability({
        capability: changeLastDay,
        company: world.address,
        sent: { day: inApril(LAST_DAY), personId },
      }),
    ),
  ).resolves.toMatchObject({ status: "ready" });

  const { day, hour } = whenOf(one);

  const runMorning = async () => {
    world.at(inApril(LAST_DAY + 1), MORNING);

    if (morning === "runs") {
      await closeLastDays({ now: new Date(), organizationId: world.organizationId });
    }
  };

  if (day > LAST_DAY && hour > MORNING) {
    await runMorning();
  }

  world.at(inApril(day), hour);
  await happen(one, world);
  world.at(inApril(day), hour + FOUND_AFTER);
  await world.passHour();

  if (day === LAST_DAY || hour < MORNING) {
    await runMorning();
  }

  for (const next of [inApril(LAST_DAY + 1), "2027-05-01", "2027-05-02", "2027-06-02"]) {
    world.at(next);
    // oxlint-disable-next-line no-await-in-loop -- Days come one after the other.
    await world.passHour();
  }

  const { card, payments } = await world.readAsked();
  const asked = plan === "card" ? card : payments.filter(({ kind }) => kind === "used");

  expect(asked.reduce((sum, { cents }) => sum + cents, 0)).toBe(expectedCents(one));
}
