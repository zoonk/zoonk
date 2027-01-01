export function getSubjectPath(classSubjectId: string) {
  return `/subjects/${classSubjectId}` as const;
}

/** A topic of a student's subject, with its lessons. */
export function getOwnTopicPath({
  classSubjectId,
  topicId,
}: {
  classSubjectId: string;
  topicId: string;
}) {
  return `${getSubjectPath(classSubjectId)}/${topicId}` as const;
}

/** What a student handed in, in one subject. */
export function getOwnDonePath(classSubjectId: string) {
  return `${getSubjectPath(classSubjectId)}/work` as const;
}
