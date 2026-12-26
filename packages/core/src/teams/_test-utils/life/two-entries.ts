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

  if (kept === mine) {
    for (const list of model.lists) {
      carryList(list, { invited, mine });
    }
  }

  Object.assign(kept, {
    account: mine.account,
    email: kept.email ?? gone.email,
    // Whoever is in already stays in, whatever first day the other entry still waits for.
    first:
      wasIn && kept.first !== null && kept.first > today ? gone.first : (kept.first ?? gone.first),
    last: kept.last ?? gone.last,
    list: kept.list ?? gone.list,
    name: invited.name,
    number: kept.number ?? gone.number,
    was: [...kept.was, ...gone.was, gone.id],
  });

  if (holds(role, kept.role) && role !== kept.role) {
    Object.assign(kept, { role, roleSince: today });
  }

  if (kept.role === "owns") {
    kept.last = ownersLast;
  }

  model.places = model.places.filter((place) => place !== gone);

  // Somebody who was in doesn't lose their place to a press of their own.
  const entered = model.enter(kept, { isOwner: wasIn });
  const days = { others: [...kept.stays, ...kept.past], since: model.findFirstDay(), today };
  kept.past.push(...leaveOut(stays, days), ...leaveOut(gone.past, days));
  return entered;
}

/**
 * What a list did to either is there to undo, under the one name they have from now on. It never brought in whoever
 * came on their own, so what they have of it are the facts it said.
 */
function carryList(list: Listed, { invited, mine }: { invited: Place; mine: Place }): void {
  const nameNow = (name: string) => (name === mine.name ? invited.name : name);
  const { email, first, number } = mine;

  // No account goes back to an email it didn't have.
  for (const { before, name } of list.changed) {
    if (name === invited.name && before.email !== undefined) {
      before.email = email;
    }
  }

  if (list.added.includes(invited.name)) {
    list.changed.push({
      after: {
        ...(invited.email !== null && { email: invited.email }),
        ...(invited.first !== null && { first: invited.first }),
        ...(invited.number !== null && { number: invited.number }),
      },
      before: { email, first, number },
      name: invited.name,
    });
  }

  list.added = list.added.filter((name) => name !== invited.name).map((name) => nameNow(name));
  list.ended = list.ended.filter(({ name }) => name !== invited.name);
  list.left = list.left.filter((name) => name !== invited.name).map((name) => nameNow(name));

  for (const one of [...list.changed, ...list.ended, ...list.known]) {
    one.name = nameNow(one.name);
  }

  list.changed = joinChanged(list.changed, invited.name);

  // An account's own email is nobody's to write over.
  for (const { name, says } of list.known) {
    if (name === invited.name && email !== null) {
      delete says.email;
    }
  }
}

/** Changed in both entries to the same, a fact goes back to what either had. */
function joinChanged(changed: Listed["changed"], who: string): Listed["changed"] {
  const [one, ...others] = changed.filter(({ name }) => name === who);

  for (const other of others) {
    for (const fact of ["email", "first", "number"] as const) {
      if (one && other.after[fact] !== undefined && other.after[fact] === one.after[fact]) {
        one.before[fact] ??= other.before[fact];
        other.after[fact] = undefined;
      }
    }
  }

  return changed;
}

/** The days of some stays without those of others, which only count since a day. */
function leaveOut(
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
