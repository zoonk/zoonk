/** The Trickster's intro, or his result once he was fought. */
export function getFightHref(planItemId: string) {
  return `/challenge/${planItemId}` as const;
}
