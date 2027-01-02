import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type ComponentProps, Suspense } from "react";
import { ListSkeleton } from "../student-app/list-skeleton";

/** What a page of rows shows, with its way back there until it's read. */
export function ListPage({
  back,
  children,
}: Pick<ComponentProps<typeof PlaceChildPage>, "back" | "children">) {
  return (
    <Suspense
      fallback={
        <PlaceChildPage back={back} title={<PendingTitle />}>
          <ListSkeleton />
        </PlaceChildPage>
      }
    >
      {children}
    </Suspense>
  );
}
