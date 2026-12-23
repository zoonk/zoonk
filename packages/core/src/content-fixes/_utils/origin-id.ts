/** What a screen or a question goes by, whichever row takes its place. */
export function toOriginId({ id, originId }: { id: string; originId: string | null }): string {
  return originId ?? id;
}
