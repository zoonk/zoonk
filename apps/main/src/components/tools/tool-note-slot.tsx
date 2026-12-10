import { type ReactNode } from "react";

/**
 * The lines under a free tool's box: what it says about the material, then the page's note until a
 * send is refused, and what refused it in the note's place. On a page with a note it holds a row's
 * height from the first frame, so the examples under it never move when a line comes.
 */
export function ToolNoteSlot({
  note,
  notices,
  refused,
}: {
  note?: ReactNode;
  notices: ReactNode;
  refused: ReactNode;
}) {
  if (!note) {
    return (
      <>
        {notices}
        {refused}
      </>
    );
  }

  return (
    <div className="flex min-h-11 flex-col justify-center gap-3" data-slot="tool-note">
      {notices}
      {refused ?? note}
    </div>
  );
}
