import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BottomBarSkeleton } from "@zoonk/ui/components/bottom-bar";
import { Skeleton } from "@zoonk/ui/components/skeleton";

const FACES = 24;

export function AttendanceSkeleton({ back }: { back: { href: string; label: string } }) {
  return (
    <PlaceChildPage
      back={back}
      bar={<BottomBarSkeleton />}
      className="gap-5"
      title={<PendingTitle />}
    >
      <div
        aria-hidden="true"
        className="grid grid-cols-4 gap-1.5 sm:grid-cols-5 sm:gap-2 lg:grid-cols-7 lg:gap-3"
      >
        {Array.from({ length: FACES }, (_, index) => (
          <Skeleton className="h-17 rounded-xl lg:h-28" key={index} />
        ))}
      </div>
    </PlaceChildPage>
  );
}
