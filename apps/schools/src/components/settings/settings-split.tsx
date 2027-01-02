import { Suspense } from "react";
import { ListAloneMark } from "./list-alone-mark";

/**
 * From `lg`, the list takes only what its names need and scrolls by itself, and the detail, which may hold a
 * table, takes the rest. Each has the frame's gutter on both its sides, and the detail has the page's bottom room.
 * Under it, what was picked takes the list's place.
 */
export function SettingsSplit({
  children,
  list,
}: {
  /** The open setting, or the one that opens by itself before anything is picked. */
  children: React.ReactNode;
  list: React.ReactNode;
}) {
  return (
    <div className="contents lg:-mx-(--page-gutter) lg:-mb-(--page-bottom) lg:grid lg:flex-1 lg:grid-cols-[calc(16rem+2*var(--page-gutter))_minmax(0,1fr)] xl:grid-cols-[calc(17rem+2*var(--page-gutter))_minmax(0,1fr)]">
      {/* An address with a part nobody can list ahead is always a picked setting's, so nothing stands in. */}
      <Suspense fallback={null}>
        <ListAloneMark />
      </Suspense>

      <div className="hidden max-lg:peer-data-list-alone:contents lg:sticky lg:top-0 lg:block lg:max-h-dvh lg:min-w-0 lg:self-start lg:overflow-y-auto lg:overscroll-contain lg:px-(--page-gutter) lg:pb-8">
        {list}
      </div>

      <div className="lg:border-border contents max-lg:peer-data-list-alone:hidden lg:flex lg:min-w-0 lg:flex-col lg:border-s lg:px-(--page-gutter) lg:pb-(--page-bottom)">
        {children}
      </div>
    </div>
  );
}
