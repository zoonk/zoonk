import { type listWaitingPeople } from "@zoonk/core/teams/joining/answer-people";
import { type z } from "zod";

export type WaitingPerson = z.output<(typeof listWaitingPeople)["output"]>[number];

export type Listed = WaitingPerson["maybe"][number];

/** Nobody on the list, so they come in as somebody new. */
const NOBODY = "nobody";

/** By whoever waits: who on the list somebody said they are. */
export type Picks = Readonly<Record<string, string>>;

/** A name on the list is picked before anybody says so when it's the very same, and nobody else who waits has it. */
function findSure(people: readonly WaitingPerson[]): Picks {
  const exact = people.flatMap(({ id, maybe }) => {
    const same = maybe.filter(({ isExact }) => isExact);
    return same.length === 1 && same[0] ? [{ id, listedId: same[0].id }] : [];
  });

  return Object.fromEntries(
    exact
      .filter(({ listedId }) => exact.filter((one) => one.listedId === listedId).length === 1)
      .map(({ id, listedId }) => [id, listedId]),
  );
}

export function readPicks(people: readonly WaitingPerson[], said: Picks): Picks {
  return { ...findSure(people), ...said };
}

/** As the change takes it. Whoever nobody answered for is left out, so the company is asked again later. */
export function toSame(personIds: readonly string[], picks: Picks): Record<string, string | null> {
  return Object.fromEntries(
    personIds.flatMap((id) => {
      const picked = picks[id];
      return picked ? [[id, picked === NOBODY ? null : picked] as const] : [];
    }),
  );
}

export { NOBODY };
