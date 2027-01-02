import { CoverShelf } from "@zoonk/learn/_components/cover";
import { CoverSkeleton } from "@zoonk/learn/_components/cover-skeleton";
import { PictureCardSkeleton, PictureCards } from "@zoonk/learn/_components/picture-card";

export function HomeSkeleton() {
  return (
    <CoverShelf aria-hidden="true">
      <CoverSkeleton />
      <PictureCards>
        <PictureCardSkeleton />
        <PictureCardSkeleton />
      </PictureCards>
    </CoverShelf>
  );
}
