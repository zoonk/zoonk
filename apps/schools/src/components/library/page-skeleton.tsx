import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";

const ROWS = ["w-52", "w-40", "w-60", "w-32"];

/** The frame of a page opened from the library while what's on it is read. */
export function LibraryChildSkeleton({ back }: { back: { href: string; label: string } }) {
  return (
    <PlaceChildPage back={back} title={<PendingTitle />}>
      <div aria-hidden="true" className="flex flex-col gap-6">
        <Skeleton className="h-20 max-w-xl rounded-md" />
        {ROWS.map((width) => (
          <Skeleton className={`${width} h-4 rounded-sm`} key={width} />
        ))}
      </div>
    </PlaceChildPage>
  );
}
