import { db } from "@zoonk/db";
import { expect } from "vitest";
import { findWhoCanAct } from "../../people/_utils/owners";
import { checkNow } from "../check-plan";
import { findMonth } from "../model-calendar";
import { type CardLine, listCardLines } from "../model-money";
import { checkOwed } from "./bill-moves";
import { type Life } from "./life";

const nameLine = ({ cents, from, kind, method, to }: CardLine) =>
  `${from} – ${to} ${kind}: ${cents} on ${method}`;

/** Who's on the company's list, since when they're in and until when, and who can act for it. */
async function checkPeople({ model, world }: Life): Promise<void> {
  const [places, able] = await Promise.all([
    world.readPlaces(),
    findWhoCanAct(db, { organizationIds: [world.organizationId], roles: ["owns", "runs"] }),
  ]);

  expect({ able: able.map(({ name }) => name).toSorted(), places }).toStrictEqual({
    able: model.places
      .filter((place) => model.mayAct(place, "runs"))
      .map(({ name }) => name)
      .toSorted(),
    places: model.places
      .filter((place) => model.isHere(place))
      .map((place) => ({
        first: place.first,
        isIn: model.isIn(place),
        isYes: place.isYes,
        last: place.last,
        name: place.name,
        role: place.role,
      }))
      .toSorted((a, b) => a.name.localeCompare(b.name)),
  });
}

/** Every line on an invoice of its cards, for each month that's over. */
export async function checkInvoices({ model, world }: Life): Promise<void> {
  const { card } = await world.readAsked();
  const { plan } = model;

  const isOver = ({ from, method }: CardLine) => {
    // One resumed with a new billing date is two to the model.
    const one = plan.cards.findLast((other) => other.method === method && other.from <= from);

    // One our team left paused begins no other month, so its last one is asked for once it ends or goes on.
    return (
      one !== undefined &&
      (one.isEnded ||
        one.isClosed ||
        findMonth(one.from, one.pausedOn ? (one.knownFrom ?? one.from) : plan.today, one.shift)
          .from > from)
    );
  };

  expect(
    card.map((line) => nameLine({ ...line, kind: String(line.kind) })).toSorted(),
  ).toStrictEqual(
    listCardLines(plan)
      .filter((line) => isOver(line))
      .map((line) => nameLine(line))
      .toSorted(),
  );
}

/** Everything somebody could read or press at this moment. */
export async function checkLife(life: Life): Promise<void> {
  const { model, world } = life;
  await checkPeople(life);
  model.countPeople();
  const [owner] = model.listOwners();

  const reads = owner?.account ? await world.readAs(owner.account) : null;
  await checkNow({ model: model.plan, owner: reads, world });

  if (reads) {
    await checkOwed(life, reads);
  }
}

/** Whatever happened to every card before, its owner can add another once nothing is on. */
export async function checkMayPay({ model, world }: Life): Promise<void> {
  const { plan } = model;

  if (!plan.isClosed && !plan.isOpen() && !plan.card && !plan.getNext()) {
    await expect(world.canPay()).resolves.toBe(true);
  }
}
