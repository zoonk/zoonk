import { PAID_PARAM } from "@zoonk/core/teams/money/billing-paths";

type GivenThing =
  | { kind: "situation"; situationId: string }
  | { kind: "training"; trainingId: string };

/** Opens who gets it as its page does. */
export const GIVE_PARAM = "give";

/** Who gets it, for somebody who leaves to pay in the middle of it. */
export const TO_PARAM = "to";

/** The page of what's given, with who gets it open. Goes after a company's address. */
export function getGivePath(thing: GivenThing, personIds: readonly string[] = []): string {
  const page =
    thing.kind === "training"
      ? `/courses/${thing.trainingId}`
      : `/practice/situation/${thing.situationId}`;

  const to = personIds.length > 0 ? `&${TO_PARAM}=${personIds.join(",")}` : "";
  return `${page}?${GIVE_PARAM}=1${to}`;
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
