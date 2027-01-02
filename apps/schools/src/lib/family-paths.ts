/** One child, as their family sees them. */
export function getChildPath(personId: string) {
  return `/children/${personId}` as const;
}

/** Which of a family's children is away or late. */
export const AWAY_PATH = "/children/away";

/** Which of a family's children they write to the school about. */
export const WRITE_PATH = "/children/write";

/** Whom at the school a family writes to about one child. */
export function getWritePath(personId: string) {
  return `${getChildPath(personId)}/write` as const;
}

/** Says ahead that one child won't come, or comes later. */
export function getAwayPath(personId: string) {
  return `${getChildPath(personId)}/away` as const;
}

/** How a child is doing: their grades once shared, what teachers wrote and the days they were away. */
export function getReportPath(personId: string) {
  return `${getChildPath(personId)}/report` as const;
}

/** A talk, by a copy of its first message. */
export function getTalkPath(deliveryId: string) {
  return `/messages/${deliveryId}` as const;
}

/** A message to many: how far it got and what each family said. */
export function getSentMessagePath(deliveryId: string) {
  return `/messages/sent/${deliveryId}` as const;
}

/** Writing to a class's families, or to one. */
export function getNewMessagePath({ classId, personId }: { classId: string; personId?: string }) {
  return `/messages/new?class=${classId}${personId ? (`&for=${personId}` as const) : ""}` as const;
}

/** What a family sent with an answer, or a recording that came with their words. */
export function getAnswerFilePath(
  deliveryId: string,
  /** A paper's own name, or a place in the story of an absence. */
  which: string,
) {
  return `/api/message-files/${deliveryId}/${which}` as const;
}
