const DRAFT_PARAM = "draft";

/** The page of something of ours, opened from a draft that taking it may put away. */
export function fromDraft(path: string, trainingId: string): string {
  return `${path}${path.includes("?") ? "&" : "?"}${DRAFT_PARAM}=${trainingId}`;
}

export function readDraft(
  query: Readonly<Record<string, string[] | string | undefined>>,
): string | undefined {
  const draft = query[DRAFT_PARAM];
  return typeof draft === "string" ? draft : undefined;
}
