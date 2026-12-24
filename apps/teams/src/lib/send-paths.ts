type SentThing =
  | { kind: "situation"; situationId: string }
  | { kind: "training"; trainingId: string };

export const PEOPLE_PARAM = "people";

/** After a company's address: its own page, where Give asks who gets it and whoever may not give reads it. */
export function getThingPath(thing: SentThing): string {
  return thing.kind === "training"
    ? `/courses/${thing.trainingId}`
    : `/practice/situation/${thing.situationId}`;
}

/** After a company's address: one thing to send to a group chat, with its price and the message written. */
export function getSendPath(thing: SentThing, people?: number): string {
  const id = thing.kind === "training" ? thing.trainingId : thing.situationId;
  return `/send?${thing.kind}=${id}${people ? `&${PEOPLE_PARAM}=${people}` : ""}`;
}
