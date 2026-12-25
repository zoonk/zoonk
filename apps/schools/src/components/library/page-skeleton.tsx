import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { useExtracted } from "next-intl";
import { Suspense } from "react";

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

/** What a page about a class or something in the library shows, with its frame there until it's read. */
export function ReadPage({
  children,
  from,
}: {
  children: React.ReactNode;
  from: "classes" | "library";
}) {
  const t = useExtracted();

  const label = {
    classes: t({ description: "The groups of students a school teaches.", message: "Classes" }),
    library: t({ description: "A school's official topics.", message: "Library" }),
  }[from];

  return (
    <Suspense fallback={<LibraryChildSkeleton back={{ href: `/${from}`, label }} />}>
      {children}
    </Suspense>
  );
}
