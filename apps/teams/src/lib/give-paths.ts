import { PAID_PARAM } from "@zoonk/core/teams/money/billing-paths";

type GivenThing =
  | { kind: "situation"; situationId: string }
  | { kind: "training"; trainingId: string };

/** Opens who gets it as its page does. */
export const GIVE_PARAM = "give";

/** Who gets it, for somebody who leaves to pay in the middle of it: their ids, their teams' or `EVERYONE`. */
export const TO_PARAM = "to";
export const EVERYONE = "everyone";

/** An address holds no more than these, and some of them would pass for all. */
const MOST_PICKED = 50;

type GivenTo =
  | { kind: "everyone" }
  | { groupIds?: readonly string[]; kind: "some"; personIds?: readonly string[] };

function toPicked(to: GivenTo | undefined): string[] {
  if (to?.kind === "everyone") {
    return [EVERYONE];
  }

  const ids = [...(to?.groupIds ?? []), ...(to?.personIds ?? [])];
  return ids.length > MOST_PICKED ? [] : ids;
}

/** The page of what's given, with who gets it open. Goes after a company's address. */
export function getGivePath(thing: GivenThing, to?: GivenTo): string {
  const page =
    thing.kind === "training"
      ? `/courses/${thing.trainingId}`
      : `/practice/situation/${thing.situationId}`;

  const picked = toPicked(to);
  const asked = picked.length > 0 ? `&${TO_PARAM}=${picked.join(",")}` : "";
  return `${page}?${GIVE_PARAM}=1${asked}`;
}

/** Another page of the same thing, with what this address asks of it. */
export function keepGiving(
  path: string,
  query: Readonly<Record<string, string[] | string | undefined>>,
): string {
  const kept = [GIVE_PARAM, PAID_PARAM, TO_PARAM].flatMap((name) => {
    const value = query[name];
    return typeof value === "string" ? [[name, value]] : [];
  });

  return kept.length > 0 ? `${path}?${new URLSearchParams(kept)}` : path;
}
