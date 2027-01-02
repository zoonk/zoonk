import { toWholeCents } from "./model-ai";
import {
  type ModelMonth,
  after,
  before,
  findMonth,
  getMonth,
  listDays,
  listMonths,
  total,
} from "./model-calendar";
import { type ModelCard, type ModelContract, type ModelStay, keyOf } from "./model-plans";
import { type PlanModel } from "./plan-model";

export type Row = {
  cents: number;
  contract: string;
  dueOn: string;
  kind: "agreed" | "used";
  /** Admin has a button for it. */
  mayBePaid: boolean;
  paidOn: string | null;
};

type SoFar = { cents: number; contract: string; dueOn: string; readyOn: string };
/** `to` is the first day of the month after it, as Stripe writes a period. */
export type CardLine = {
  cents: number;
  from: string;
  kind: string;
  /** The card it was bought with, which alone pays for it. */
  method: string;
  to: string;
};
type Bill = { cents: number; from: string; to: string };

const DAYS_OF_LONGEST = 200;
const least = (one: string, other: string | null) => (other && other < one ? other : one);

const isUndone = (
  undone: ModelStay["undone"],
  { day, plan }: { day: string; plan: string },
): boolean =>
  undone !== undefined &&
  (!undone.known.includes(plan) || (undone.month?.plan === plan && undone.month.from <= day));

/** The days each of them is paid for. Two of them on a day are two, and one alone is free. */
function listPaidDays(
  model: PlanModel,
  plan: ModelCard | ModelContract,
  days: readonly string[],
): { day: string; who: string }[] {
  const stays = [...model.people]
    .flatMap(([who, own]) => own.map((stay) => ({ ...stay, who })))
    .filter(({ openedAt = 0 }) => plan.closedAt === undefined || openedAt < plan.closedAt);

  return days.flatMap((day) => {
    const there = stays.filter(
      ({ from, to, undone }) =>
        from <= day && (!to || day <= to) && !isUndone(undone, { day, plan: keyOf(plan) }),
    );

    return there.length > 1 ? there.map(({ who }) => ({ day, who })) : [];
  });
}

const countPersonDays = (...asked: Parameters<typeof listPaidDays>) =>
  listPaidDays(...asked).length;

/** What one month of a contract adds: its people by the day, and the AI that isn't inside the price. */
function countAdded(model: PlanModel, contract: ModelContract, month: ModelMonth): number {
  const { aiInside, aiUsed, price, unit } = contract;

  if (price === null) {
    return 0;
  }

  const days = listDays(month.from, least(month.to, model.findStop(contract)));
  const wholeMonth = listDays(month.from, month.to).length;

  const people =
    unit === "personMonth"
      ? Math.round((price * countPersonDays(model, contract, days)) / wholeMonth)
      : 0;

  return people + Math.max(0, toWholeCents(aiUsed.get(month.index)) - (aiInside ?? 0));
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
      // One that a closing ended is over at that moment, and nobody who comes since is on it.
      const isOver = dueOn < today || contract.closedAt !== undefined;
      const isFinal = isOver && months.every(({ index }) => closed.has(index));

      // One that added nothing says so until its last day passed.
      if (cents > 0 ? !isFinal : dueOn >= today) {
        soFar.push({ cents, contract: name, dueOn, readyOn: after(dueOn, 1) });
      } else if (isFinal && cents > 0) {
        const paid = paidOn("used", dueOn);
        rows.push({ cents, contract: name, dueOn, kind: "used", mayBePaid: !paid, paidOn: paid });
      }
    }
  }

  return { rows, soFar };
}

function hasCardDay(model: PlanModel, card: ModelCard, day: string): boolean {
  return (
    model.getFirstDay(card) <= day &&
    (!card.end || day < card.end) &&
    !card.paused.some(([first, last]) => first <= day && day <= last) &&
    !(card === model.card && model.isPaused() && model.isPaused(day)) &&
    !model.contracts.some((contract) => model.hasDay(contract, day))
  );
}

/** The days of a card's month that are its own, and what they come to. */
function listCardMonths(model: PlanModel, card: ModelCard) {
  const { aiUsed, bought, from, knownFrom } = card;

  return (knownFrom ? listMonths(from, knownFrom, bought) : []).map((month) => {
    const whole = listDays(month.from, month.to);
    const days = whole.filter((day) => hasCardDay(model, card, day));

    const people = Math.round(
      (model.personCents * countPersonDays(model, card, days)) / whole.length,
    );

    return { ai: toWholeCents(aiUsed.get(month.index)), days, month, people };
  });
}

/** Each line of the card's invoices, for the month it was used in, once all of them went out. */
export function listCardLines(
  model: PlanModel,
  cards: readonly ModelCard[] = model.cards,
): CardLine[] {
  return cards
    .flatMap((card) => listCardMonths(model, card).map((one) => ({ ...one, method: card.method })))
    .flatMap(({ ai, method, month, people }) => [
      { cents: people, from: month.from, kind: "people", method, to: after(month.to, 1) },
      { cents: ai, from: month.from, kind: "ai", method, to: after(month.to, 1) },
    ])
    .filter(({ cents }) => cents > 0);
}

/** Each month as its owner reads it, with the installments due in it. */
export function listBills(model: PlanModel): Bill[] {
  const { rows } = listExpected(model);

  const byCard = model.cards.flatMap((card) =>
    listCardMonths(model, card)
      .filter(({ ai, days }) => ai > 0 || days.length > 0)
      .map(({ ai, days, month: { from }, people }) => ({
        cents: ai + people,
        from: days[0] ?? from,
        to: days.at(-1) ?? from,
      })),
  );

  const byContract = model.contracts.flatMap((contract) => {
    const { from, isTakenBack, name } = contract;
    const stop = model.findStop(contract);
    const agreed = rows.filter((row) => row.contract === name && row.kind === "agreed");

    if (isTakenBack) {
      return [];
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

type PeopleBill = { cents: number; days: Map<string, string[]>; from: string };

/** Each bill that's by the person: its first day, and which days of whom are on it, by what `people` calls them. */
export function listPeopleBills(model: PlanModel): PeopleBill[] {
  const byCard = model.cards.flatMap((card) =>
    listCardMonths(model, card).map(({ days, month }) => ({
      days,
      month,
      plan: card,
      price: model.personCents,
    })),
  );

  const byContract = model.contracts.flatMap((contract) => {
    const { from, isTakenBack, price, unit } = contract;
    const stop = model.findStop(contract);

    return isTakenBack || price === null || unit === "everyone"
      ? []
      : listMonths(from, least(model.today, stop)).map((month) => ({
          days: listDays(month.from, least(month.to, stop)),
          month,
          plan: contract,
          price,
        }));
  });

  return [...byCard, ...byContract].flatMap(({ days, month, plan, price }) => {
    const [from] = days;
    const paid = listPaidDays(model, plan, days);
    const cents = Math.round((price * paid.length) / listDays(month.from, month.to).length);
    const byWho = Map.groupBy(paid, ({ who }) => who);

    return from === undefined
      ? []
      : [
          {
            cents,
            days: new Map([...byWho].map(([who, own]) => [who, own.map(({ day }) => day)])),
            from,
          },
        ];
  });
}

/** What came and is on no bill of a month that's over, with the first day of a plan that's still to start. */
export function listReceived(model: PlanModel) {
  const { rows } = listExpected(model);

  return model.contracts.flatMap((contract) => {
    const { from, isTakenBack, name } = contract;
    const stop = model.findStop(contract);
    const isOver = (day: string) => contract.closedAt !== undefined || day < model.today;

    return rows
      .filter(({ contract: own, kind, paidOn }) => own === name && kind === "agreed" && paidOn)
      .filter(({ dueOn }) => {
        const onLast = stop !== null && stop <= dueOn;
        const month = dueOn >= from ? findMonth(from, onLast ? stop : dueOn) : null;
        return isTakenBack || !month || !isOver(least(month.to, stop));
      })
      .map(({ cents, paidOn }) => ({
        cents,
        paidOn,
        startsOn: !isTakenBack && from > model.today ? from : null,
      }));
  });
}

/** What the owner reads: the price today, the last day of it, and what it becomes. */
export function describePlan(model: PlanModel) {
  const running = model.getRunning();
  const next = model.getNext();
  const becomes = next && { price: next.price, startsOn: next.from, unit: next.unit };

  if (!running) {
    return { kind: model.getPlan(), next: becomes };
  }

  const { end, price, unit } = running;
  const until = model.findStop(running) ?? (end >= model.today ? end : null);
  return { kind: "contract", next: becomes, price, unit, until };
}

/** The last days our team can choose for the one that runs: before it stops anyway, or any once it went on. */
export function listLastDays(
  model: PlanModel,
  contract: ModelContract,
): { from: string; to: string | null } | null {
  const { end, endedOn } = contract;
  const { today } = model;
  const next = model.getNext();

  const [to = null] = [
    endedOn && before(endedOn),
    next && before(next.from),
    end >= today ? end : null,
  ]
    .filter((day) => day !== null)
    .toSorted();

  return to && to < today ? null : { from: today, to };
}

export function mayEndOn(model: PlanModel, contract: ModelContract, day: string): boolean {
  const days = listLastDays(model, contract);
  return days !== null && day >= days.from && (!days.to || day <= days.to);
}
