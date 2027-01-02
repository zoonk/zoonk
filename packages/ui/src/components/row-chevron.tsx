import { ChevronRightIcon, ExternalLinkIcon, PlayIcon, PlusIcon } from "lucide-react";
import { BusyIcon } from "./button";

/**
 * The chevron that ends a row that opens a page, its ink on the row's end edge. The pull moves the
 * glyph, not its place: every glyph keeps a 16px slot, so the value before a ">" ends where the
 * value before a fold arrow does. It gives way to the spinner while its row is busy or held.
 */
export function RowChevron() {
  return (
    <BusyIcon className="text-muted-foreground edge ms-(--edge-pull) -me-(--edge-pull) size-4 shrink-0 self-center">
      <ChevronRightIcon aria-hidden="true" className="text-faint size-full" />
    </BusyIcon>
  );
}

/**
 * The plus that ends a row that starts something new, in the chevron's slot with its ink on the
 * same edge, so the row doesn't read as one more of the items listed under it.
 */
export function RowPlus() {
  return (
    <BusyIcon className="text-muted-foreground edge ms-(--edge-pull) -me-(--edge-pull) size-4 shrink-0 self-center [--glyph-blank-end:4] [--glyph-blank:4]">
      <PlusIcon aria-hidden="true" className="size-full" />
    </BusyIcon>
  );
}

/** The mark that ends a row opening another site or a file, in the chevron's slot with its ink on the same edge. */
export function RowOutside() {
  return (
    <BusyIcon
      className="edge ms-(--edge-pull) -me-(--edge-pull) size-4 shrink-0 self-center [--glyph-blank-end:3] [--glyph-blank:3]"
      data-slot="row-outside"
    >
      <ExternalLinkIcon aria-hidden="true" className="text-faint size-full" />
    </BusyIcon>
  );
}

/**
 * The play mark that ends a row that plays a lesson at once, in the chevron's slot with its ink on
 * the same edge. A chevron would promise a page to read first.
 */
export function RowPlay() {
  return (
    <BusyIcon
      className="edge ms-(--edge-pull) -me-(--edge-pull) size-4 shrink-0 self-center [--glyph-blank-end:2] [--glyph-blank:4]"
      data-slot="row-play"
    >
      <PlayIcon aria-hidden="true" className="size-full" />
    </BusyIcon>
  );
}
