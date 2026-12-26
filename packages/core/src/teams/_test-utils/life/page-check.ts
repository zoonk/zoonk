import { expect } from "vitest";
import { seePeopleBill } from "../../money/see-people-bill";
import { total } from "../model-calendar";
import { listPeopleBills } from "../model-money";
import { type Life } from "./life";

/**
 * The page of every bill, past ones too: each person by name with the days they're paid for, none of them twice, and
 * together the bill's own amount. Somebody who had two entries is one person, whichever of them each day is under.
 */
export async function checkPeopleBills({ model, world }: Life): Promise<void> {
  const [owner] = model.listOwners();

  if (!owner?.account) {
    return;
  }

  const { account } = owner;
  model.countPeople();
  const bills = listPeopleBills(model.plan);

  const pages = await Promise.all(
    bills.map(async ({ from, ...bill }) => {
      const answer = await world.press(account, seePeopleBill, { firstDay: from });
      const page = seePeopleBill.output.parse(answer.status === "ready" ? answer.data : null);

      return { ...bill, from, page };
    }),
  );

  for (const { cents, days, from, page } of pages) {
    const byWho = Map.groupBy(page.people, ({ id }) => model.whoIs(id));
    // An undone list leaves no record of whoever never came in, so a bill from before it can't name them.
    const isWhole = !days.has("undone");
    const nameOf = (id: string) => model.places.find((place) => place.id === id)?.name ?? id;

    expect({
      added: total(page.people.map((one) => one.cents)) + page.otherCents,
      cents: page.cents,
      from,
      others: isWhole ? page.otherCents : 0,
      people: isWhole
        ? [...byWho]
            .map(([id, own]) => `${nameOf(id)}: ${total(own.map((one) => one.days))}`)
            .toSorted()
        : [],
      twice: page.people
        .filter((one) => one.days > new Set(days.get(model.whoIs(one.id))).size)
        .map(({ name }) => name),
    }).toStrictEqual({
      added: cents,
      cents,
      from,
      others: 0,
      people: isWhole
        ? [...days].map(([id, own]) => `${nameOf(id)}: ${own.length}`).toSorted()
        : [],
      twice: [],
    });
  }
}
