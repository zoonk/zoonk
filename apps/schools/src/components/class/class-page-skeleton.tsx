import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { TILES_CLASS } from "../look/student-tile";

const TILES = 14;

/** A page about one class, before its name is known: a cover's room, then its tiles. */
export function ClassPageSkeleton() {
  return (
    <PlaceChildPage back={{ href: "/classes", label: "" }} title={<PendingTitle />}>
      <div aria-hidden="true" className={TILES_CLASS}>
        {Array.from({ length: TILES }, (_, index) => (
          <Skeleton className="h-20 rounded-xl lg:h-28" key={index} />
        ))}
      </div>
    </PlaceChildPage>
  );
}
