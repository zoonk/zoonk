type SentThing =
  | { kind: "situation"; situationId: string }
  | { kind: "training"; trainingId: string };

export const LINK_PARAM = "link";

/** Where whoever opens a link they just sent shows up. Goes after a company's address. */
export const LINK_PEOPLE_PATH = `/people?${LINK_PARAM}=1`;

/** Goes after a company's address. */
export function getThingPath(thing: SentThing): string {
  return thing.kind === "training"
    ? `/courses/${thing.trainingId}`
    : `/practice/situation/${thing.situationId}`;
}
