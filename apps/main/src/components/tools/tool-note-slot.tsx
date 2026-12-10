import { type ReactNode } from "react";

/**
 * The line under a free tool's box: the page's note until a send is refused, then what refused it.
 * On a page with a note it holds a row's height from the first frame, so the examples under it
 * never move when a refusal takes the note's place.
 */
export function ToolNoteSlot({ note, refused }: { note?: ReactNode; refused: ReactNode }) {
  if (!note) {
    return refused;
  }

  return (
    <div className="flex min-h-11 flex-col justify-center" data-slot="tool-note">
      {refused ?? note}
    </div>
  );
}
