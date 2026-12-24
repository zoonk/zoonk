type SentThing =
  | { kind: "situation"; situationId: string }
  | { kind: "training"; trainingId: string };

export const PEOPLE_PARAM = "people";

/** Goes after a company's address. */
export function getThingPath(thing: SentThing): string {
  return thing.kind === "training"
    ? `/courses/${thing.trainingId}`
    : `/practice/situation/${thing.situationId}`;
}

/** Goes after a company's address. */
export function getSendPath(thing: SentThing, people?: number): string {
  const id = thing.kind === "training" ? thing.trainingId : thing.situationId;
  return `/send?${thing.kind}=${id}${people ? `&${PEOPLE_PARAM}=${people}` : ""}`;
}
