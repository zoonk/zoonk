import {
  type ModelMonth,
  after,
  findMonth,
  getMonth,
  listDays,
  listMonths,
  total,
} from "./model-calendar";
import { type ModelCard, type ModelContract, type PlanModel, getCardMonth } from "./plan-model";

export type Row = {
  cents: number;
  contract: string;
  dueOn: string;
  kind: "agreed" | "used";
  /** Admin has a button for it. */
  mayBePaid: boolean;
  paidOn: string | null;
};

type SoFar = { cents: number; contract: string; dueOn: string };
type Bill = { cents: number; from: string; to: string };

const CARD_PRICE = 500;
const DAYS_OF_LONGEST = 100;
const least = (one: string, other: string | null) => (other && other < one ? other : one);

/** Two of them on a day are two, and one alone is free. */
function countPersonDays(model: PlanModel, days: readonly string[]): number {
  const stays = [...model.people.values()].flat();

  return total(
    days.map((day) => {
      const there = stays.filter(({ from, to }) => from <= day && (!to || day <= to)).length;
      return there > 1 ? there : 0;
    }),
  );
}

/** What one month of a contract adds: its people by the day, and the AI that isn't inside the price. */
function countAdded(model: PlanModel, contract: ModelContract, month: ModelMonth): number {
  const { aiInside, aiUsed, price, unit } = contract;

  if (price === null) {
    return 0;
  }

  const days = listDays(month.from, least(month.to, model.findStop(contract)));
  const wholeMonth = listDays(month.from, month.to).length;

  const people =
    unit === "personMonth" ? Math.round((price * countPersonDays(model, days)) / wholeMonth) : 0;

  return people + Math.max(0, (aiUsed.get(month.index) ?? 0) - (aiInside ?? 0));
}

type Group = { dueOn: string; months: ModelMonth[] };

/** The months each payment asks for, until the one with today or the one it stops in. */
function listGroups(model: PlanModel, contract: ModelContract): Group[] {
  const { end, every, from, unit } = contract;
  const stop = model.findStop(contract);
  const lastAgreed = findMonth(from, end).index;
  const groups: Group[] = [];
  let months: ModelMonth[] = [];

  // Far enough for the longest that can be on, and then only the ones that began.
  const until = stop ?? after(model.today > end ? model.today : end, DAYS_OF_LONGEST);

  for (const month of listMonths(from, until)) {
    months.push(month);
    const isPastAgreed = month.index > lastAgreed;
    const isAtOnce = every === null && unit === "personMonth" && !isPastAgreed;
    const isFull = !isAtOnce && months.length === (every ?? 1);
    const isStop = stop !== null && stop <= month.to;

    if (isFull || month.index === lastAgreed || isStop) {
      groups.push({ dueOn: least(month.to, stop), months });
      months = [];
    }
  }

  return groups.filter((group) => (group.months[0]?.from ?? "") <= model.today);
}

/** A price for everybody, in equal parts at the end of the first month of each. The last has the cents left. */
function listInstallments({ end, every, from, price, unit }: ModelContract) {
  if (price === null || unit === "personMonth") {
    return [];
  }

  const last = findMonth(from, end).index;
  const due: string[] = [];

  for (let index = 0; index <= last; index += every ?? last + 1) {
    due.push(least(getMonth(from, index).to, end));
  }

  const each = Math.floor(price / due.length);

  return due.map((dueOn, index) => ({
    cents: index === due.length - 1 ? price - each * (due.length - 1) : each,
    dueOn,
  }));
}

/** Everything that's asked for today, and what isn't yet because one of its months isn't on a closed bill. */
export function listExpected(model: PlanModel): { rows: Row[]; soFar: SoFar[] } {
  const { today } = model;
  const rows: Row[] = [];
  const soFar: SoFar[] = [];

  for (const contract of model.contracts) {
    const { closed, from, isTakenBack, name, price, received } = contract;
    const stop = model.findStop(contract);
    const paidOn = (kind: Row["kind"], dueOn: string) => received.get(`${kind} ${dueOn}`) ?? null;

    const asked = listInstallments(contract).filter(
      ({ dueOn }) => paidOn("agreed", dueOn) || (!isTakenBack && (!stop || dueOn <= stop)),
    );

    const next = asked.find(({ dueOn }) => !paidOn("agreed", dueOn) && dueOn >= today);

    rows.push(
      ...asked.map(({ cents, dueOn }) => ({
        cents,
        contract: name,
        dueOn,
        kind: "agreed" as const,
        mayBePaid: !paidOn("agreed", dueOn) && (dueOn < today || dueOn === next?.dueOn),
        paidOn: paidOn("agreed", dueOn),
      })),
    );

    const isCounted = !isTakenBack && price !== null && from <= today;

    for (const { dueOn, months } of isCounted ? listGroups(model, contract) : []) {
      const added = months.filter((month) => month.from <= today);
      const cents = total(added.map((month) => countAdded(model, contract, month)));
      const isFinal = dueOn < today && months.every(({ index }) => closed.has(index));

      if (!isFinal && (cents > 0 || dueOn >= today)) {
        soFar.push({ cents, contract: name, dueOn });
      } else if (isFinal && cents > 0) {
        const paid = paidOn("used", dueOn);
        rows.push({ cents, contract: name, dueOn, kind: "used", mayBePaid: !paid, paidOn: paid });
      }
    }
  }

  return { rows, soFar };
}

function hasCardDay(model: PlanModel, card: ModelCard, day: string): boolean {
  const earlier = model.cards.slice(0, model.cards.indexOf(card));

  return (
    card.from <= day &&
    (!card.end || day < card.end) &&
    !card.paused.some(([first, last]) => first <= day && day <= last) &&
    !(card === model.card && model.isPaused() && model.isPaused(day)) &&
    !model.contracts.some((contract) => model.hasDay(contract, day)) &&
    !earlier.some((one) => hasCardDay(model, one, day))
  );
}

/** The days of a card's month that are its own, and what they come to. */
function listCardMonths(model: PlanModel, card: ModelCard) {
  const months: { ai: number; days: string[]; index: number; people: number }[] = [];

  for (let index = 0; getCardMonth(card, index).from <= model.today; index += 1) {
    const { from, to } = getCardMonth(card, index);
    const days = listDays(from, to).filter((day) => hasCardDay(model, card, day));
    const whole = listDays(from, to).length;
    const people = Math.round((CARD_PRICE * countPersonDays(model, days)) / whole);
    months.push({ ai: card.aiUsed.get(index) ?? 0, days, index, people });
  }

  return months;
}

/** Each line of the card's invoices, once all of them went out. */
export function listCardLines(model: PlanModel): number[] {
  return model.cards
    .flatMap((card) => listCardMonths(model, card))
    .flatMap(({ ai, people }) => [people, ai])
    .filter((cents) => cents > 0);
}

/** The last day on a closed bill. Nothing can start on it or before. */
export function findClosedDay(model: PlanModel): string | null {
  const byContract = model.contracts.flatMap((contract) =>
    [...contract.closed].map((index) =>
      least(getMonth(contract.from, index).to, model.findStop(contract)),
    ),
  );

  const byCard = model.cards.flatMap((card) =>
    listCardMonths(model, card)
      .filter(({ index }) => card.closed.has(index))
      .flatMap(({ days }) => days),
  );

  return [...byContract, ...byCard].toSorted().at(-1) ?? null;
}

/** Each month as its owner reads it, with the installments due in it. */
export function listBills(model: PlanModel): Bill[] {
  const { rows } = listExpected(model);

  const byCard = model.cards.flatMap((card) =>
    listCardMonths(model, card)
      .filter(({ ai, days }) => ai > 0 || days.length > 0)
      .map(({ ai, days, index, people }) => {
        const { from } = getCardMonth(card, index);
        return { cents: ai + people, from: days[0] ?? from, to: days.at(-1) ?? from };
      }),
  );

  const byContract = model.contracts.flatMap((contract) => {
    const { from, isTakenBack, name } = contract;
    const stop = model.findStop(contract);
    const agreed = rows.filter((row) => row.contract === name && row.kind === "agreed");

    if (isTakenBack) {
      return agreed.flatMap(({ cents, paidOn }) =>
        paidOn ? [{ cents, from: paidOn, to: paidOn }] : [],
      );
    }

    const bills: Bill[] = [];

    for (const month of listMonths(from, least(model.today, stop))) {
      const to = least(month.to, stop);
      const isLast = to === stop;

      const due = agreed.filter(({ dueOn }) => dueOn >= month.from && (dueOn <= to || isLast));

      const cents = countAdded(model, contract, month) + total(due.map((row) => row.cents));
      bills.push({ cents, from: month.from, to });
    }

    return bills;
  });

  return [...byCard, ...byContract];
}

/** What the owner reads: the price today, the last day of it, and what it becomes. */
export function describePlan(model: PlanModel) {
  const running = model.getRunning();
  const next = model.getNext();
  const becomes = next && { price: next.price, startsOn: next.from, unit: next.unit };

  if (!running) {
    return model.card ? { kind: "card", next: becomes } : { kind: "none" };
  }

  const { end, price, unit } = running;
  const until = model.findStop(running) ?? (end >= model.today ? end : null);
  return { kind: "contract", next: becomes, price, unit, until };
}

/** The last days our team can choose for the one that runs. */
export function mayEndOn(model: PlanModel, contract: ModelContract, day: string): boolean {
  const { end, endedOn } = contract;
  const next = model.getNext();

  return (
    day >= model.today &&
    (!endedOn || day < endedOn) &&
    (!next || after(day, 1) <= next.from) &&
    (end < model.today || day <= end)
  );
}
