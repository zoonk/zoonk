import { registerCompanyLeaver } from "@zoonk/auth/company-leaver";
import { describe, expect, it } from "vitest";
import {
  type OwnerCase,
  listOwnerCases,
  listTeam,
  nameOwnerCase,
} from "../_test-utils/owner-cases";
import { OwnerModel } from "../_test-utils/owner-model";
import { type OwnerWorld, makeOwnerWorld } from "../_test-utils/owner-world";
import { leaveCompanies } from "./leave-with-account";

/** A prime, so it falls on another value of each column every time. */
const STEP = 53;

/** `OWNERS=2/8` walks the second of eight parts of all of them. */
const [part, parts] = (process.env.OWNERS ?? "").split("/").map(Number);

const cases = listOwnerCases().filter((_, index) =>
  parts ? index % parts === (part ?? 0) % parts : index % STEP === 0,
);

const inOrder = ({ first, second, when }: OwnerCase) =>
  when === "after"
    ? [[first, second] as const]
    : [[first, second] as const, [second, first] as const];

/** Everything it can end as: two at once are one after the other, and either can be the first. */
function listEnds(one: OwnerCase) {
  const { job, team, when, write } = one;

  return inOrder(one).map((acts) => {
    const model = new OwnerModel(team);
    const isBetween = when === "after" && job === "on time";

    for (const act of acts) {
      model.act(act, write);

      if (isBetween) {
        model.keepOwned();
      }
    }

    model.passLastDays(listTeam(team));
    const isLeft = model.listOwners().length === 0;
    model.keepOwned();
    return { isClosed: model.isClosed, isLeft, owners: model.listOwners() };
  });
}

async function walk({ first, job, second, when }: OwnerCase, world: OwnerWorld) {
  if (when === "at once") {
    await Promise.all([world.act(first), world.act(second)]);
  } else {
    await world.act(first);

    if (job === "on time") {
      await world.runJob();
    }

    await world.act(second);

    if (job === "on time") {
      await world.runJob();
    }
  }

  await world.passLastDays();
  const isLeft = await world.isOwnerless();
  await world.runJob();

  return { isClosed: await world.isClosed(), isLeft, owners: await world.listOwners() };
}

describe("who owns a company, whatever two people do about it", () => {
  it.each(cases.map((one) => [nameOwnerCase(one), one] as const))("%s", async (_, one) => {
    registerCompanyLeaver(async (tx, userId) => {
      await leaveCompanies(tx, userId);

      if (one.write === "fails half way") {
        throw new Error("The company couldn't be handed over");
      }
    });

    const world = await makeOwnerWorld(one.team);
    const end = await walk(one, world);

    expect(listEnds(one)).toContainEqual(end);
    expect(end.owners.length > 0).toBe(!end.isClosed);
  });
});
