import { listDays } from "../model-calendar";
import { type ModelStay } from "../model-plans";
import { type Entered, type LifeModel } from "./life-model";
import { type Listed, type Place, holds } from "./life-people";

/**
 * Somebody with an entry of their own uses the invitation the company sent them, or comes by a link once it named their
 * email. That's one person from then on, by what we promise: an invitation is a yes, whoever was in stays in, the
 * higher role stays, a last day somebody set stands, and a day both were there is paid once in the month that's going
 * on. A month that's over stays as it was.
 */
export function joinEntries(
  model: LifeModel,
  { invited, mine }: { invited: Place; mine: Place },
): Entered {
  const { today } = model;
  model.joined += 1;
  // Theirs goes on once somebody let them in, and until then the one the company made does.
  const [gone, kept] = mine.isYes ? [invited, mine] : [mine, invited];
  const wasIn = model.isIn(gone);
  const { role, stays } = gone;
  // Whoever owns the company leaves by a day somebody said of them as its owner, and by no other.
  const ownersLast = mine.role === "owns" ? mine.last : null;

  for (const list of model.lists) {
    sayOfOne(list, { invited, kept, mine });
  }

  Object.assign(kept, {
    account: mine.account,
    email: kept.email ?? gone.email,
    // Whoever is in already stays in, whatever first day the other entry still waits for.
    first:
      wasIn && kept.first !== null && kept.first > today ? gone.first : (kept.first ?? gone.first),
    last: kept.last ?? gone.last,
    list: kept.list ?? gone.list,
    name: nameOf({ invited, mine }),
    number: kept.number ?? gone.number,
    oneAt: model.count,
    was: [...kept.was, ...gone.was, gone.id],
  });

  if (holds(role, kept.role) && role !== kept.role) {
    Object.assign(kept, { role, roleSince: today });
  }

  if (kept.role === "owns") {
    kept.last = ownersLast;
  }

  model.count += 1;
  model.places = model.places.filter((place) => place !== gone);

  // Somebody who was in doesn't lose their place to a press of their own.
  const entered = model.enter(kept, { isOwner: wasIn });
  const days = { others: [...kept.stays, ...kept.past], since: model.findFirstDay(), today };
  kept.past.push(...withoutDaysOf(stays, days), ...withoutDaysOf(gone.past, days));
  return entered;
}

/** The one they gave themselves, unless it's only a part of one. */
function nameOf({ invited, mine }: { invited: Place; mine: Place }): string {
  return mine.name.includes(" ") ? mine.name : invited.name;
}

/**
 * They go by one name from now on. A list that's still on its way says no more of the entry that's gone.
 */
function sayOfOne(
  list: Listed,
  { invited, kept, mine }: { invited: Place; kept: Place; mine: Place },
): void {
  const isGone = (name: string) => kept === mine && name === invited.name;
  const names = new Set([invited.name, mine.name]);
  const nameNow = (name: string) => (names.has(name) ? nameOf({ invited, mine }) : name);

  list.known = list.known.filter(({ name }) => !isGone(name));
  list.left = list.left.filter((name) => !isGone(name)).map((name) => nameNow(name));
  list.added = list.added.map((name) => nameNow(name));

  for (const one of [...list.known, ...list.changed, ...list.ended]) {
    one.name = nameNow(one.name);
  }
}

/** The days of some stays without those of others, which only count since a day. */
function withoutDaysOf(
  stays: readonly ModelStay[],
  { others, since, today }: { others: readonly ModelStay[]; since: string; today: string },
): ModelStay[] {
  const had = new Set(
    others.flatMap(({ from, to }) => listDays(from, to ?? today)).filter((day) => day >= since),
  );

  return stays.flatMap((stay) =>
    listDays(stay.from, stay.to ?? today)
      .filter((day) => !had.has(day))
      .map((day) => ({ ...stay, from: day, to: day })),
  );
}
