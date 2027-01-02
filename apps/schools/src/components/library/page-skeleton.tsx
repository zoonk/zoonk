import { PictureCardSkeleton, PictureCards } from "@zoonk/learn/_components/picture-card";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { useExtracted } from "next-intl";
import { Suspense } from "react";

const CARDS = ["a", "b", "c", "d"];

/** A shelf's place while it's read. */
export function CardsSkeleton() {
  return (
    <PictureCards aria-hidden="true">
      {CARDS.map((card) => (
        <PictureCardSkeleton key={card} />
      ))}
    </PictureCards>
  );
}

/** The frame of a page opened from the library while what's on it is read. */
export function LibraryChildSkeleton({ back }: { back: { href: string; label: string } }) {
  return (
    <PlaceChildPage back={back} title={<PendingTitle />}>
      <CardsSkeleton />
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
