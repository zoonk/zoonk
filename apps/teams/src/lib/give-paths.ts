type GivenThing =
  | { kind: "situation"; situationId: string }
  | { kind: "training"; trainingId: string };

/** Opens who gets it as its page does. */
export const GIVE_PARAM = "give";

/** The page of what's given, with who gets it open. Goes after a company's address. */
export function getGivePath(thing: GivenThing): string {
  const page =
    thing.kind === "training"
      ? `/courses/${thing.trainingId}`
      : `/practice/situation/${thing.situationId}`;

  return `${page}?${GIVE_PARAM}=1`;
}
