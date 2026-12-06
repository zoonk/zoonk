/** A replacement of one span of a message's text. */
export type Edit = { start: number; end: number; text: string };

export function applyEdits({ edits, text }: { edits: Edit[]; text: string }) {
  return edits
    .toSorted((first, second) => second.start - first.start)
    .reduce(
      (result, edit) => `${result.slice(0, edit.start)}${edit.text}${result.slice(edit.end)}`,
      text,
    );
}
