import { changeLastDay } from "../../leaving/change-last-day";
import { changeRole } from "../../people/change-role";
import { bringBackPerson, takeOutPerson } from "../../people/take-out";
import { type Life } from "./life";
import { type Entered, type Said } from "./life-model";
import { type PeopleStep } from "./people-steps";
import { findToChange, idOf, isLastOwner, press, toDay } from "./press";

export function takeOut(
  life: Life,
  { by, day, who }: Extract<PeopleStep, { what: "take out" }>,
): Promise<unknown> {
  const { model } = life;
  const personId = idOf(life, who);

  return press(life, {
    by,
    capability: takeOutPerson,
    run: (actor) => {
      const place = findToChange(life, who, actor);

      if (typeof place === "string") {
        return place;
      }

      if (isLastOwner(life, place)) {
        return "refused";
      }

      const { last, role, roleSince: since } = place;
      model.leave(place);
      place.held = { last, on: model.today, role, since };
      place.touchedAt = model.count;
      model.count += 1;
      return "ready";
    },
    sent: { personId, ...(day !== null && { day: toDay(life, day) }) },
  });
}

export function sayLastDay(
  life: Life,
  { by, day, who }: Extract<PeopleStep, { what: "say their last day" }>,
): Promise<unknown> {
  const { model } = life;
  const last = toDay(life, day);

  return press(life, {
    by,
    capability: changeLastDay,
    run: (actor) => {
      const place = findToChange(life, who, actor);

      if (typeof place === "string") {
        return place;
      }

      if (last !== null && (last < model.today || isLastOwner(life, place))) {
        return "refused";
      }

      place.last = last;
      return "ready";
    },
    sent: { day: last, personId: idOf(life, who) },
  });
}

export function giveRole(
  life: Life,
  { by, role, who }: Extract<PeopleStep, { what: "change a role" }>,
): Promise<unknown> {
  const { model } = life;

  return press(life, {
    by,
    capability: changeRole,
    run: (actor) => {
      const place = findToChange(life, who, actor);

      if (typeof place === "string") {
        return place;
      }

      if (
        (role === "owns" && actor.role !== "owns") ||
        (role !== "owns" && isLastOwner(life, place))
      ) {
        return "refused";
      }

      if (place.role !== role) {
        Object.assign(place, { role, roleSince: model.today });
      }

      place.held = null;
      return "ready";
    },
    sent: { personId: idOf(life, who), role },
  });
}

/** What came of coming back, for whoever pressed. */
const BACK: Record<Entered, Said> = {
  closed: "refused",
  in: "ready",
  needsPlan: "ready",
  notYet: "ready",
  taken: "refused",
};

export function bringBack(
  life: Life,
  { by, who }: Extract<PeopleStep, { what: "bring back" }>,
): Promise<unknown> {
  const { model } = life;

  return press(life, {
    by,
    capability: bringBackPerson,
    run: (actor) => {
      const place = model.get(who);

      if (!place || (place.isOut && !place.isYes)) {
        return "notFound";
      }

      // On somebody who waits it only tries again.
      if (!place.isOut) {
        const entered = model.enter(place);
        return entered === "needsPlan" || entered === "notYet" ? "notFound" : BACK[entered];
      }

      const { held } = place;
      const said = BACK[model.comeBack(place)];

      if (said !== "ready") {
        return said;
      }

      // Nobody took back what was said of them before the mistake.
      place.last = held?.last && held.last >= model.today ? held.last : null;

      if (held?.on === model.today && (held.role !== "owns" || actor.role === "owns")) {
        Object.assign(place, { role: held.role, roleSince: held.since });
      }

      place.held = null;
      place.touchedAt = model.count;
      model.count += 1;
      return "ready";
    },
    sent: { personId: idOf(life, who) },
  });
}
