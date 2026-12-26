/** One child, as their family sees them. */
export function getChildPath(personId: string) {
  return `/children/${personId}` as const;
}

/** How a child is doing, once a term's marks were shared with their family. */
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
