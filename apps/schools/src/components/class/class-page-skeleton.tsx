import { PictureCardSkeleton } from "@zoonk/learn/_components/picture-card";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Doors } from "../look/doors";

/** What its teacher has. */
const DOORS = 6;

/** A page about one class, before its name is known: its doors. */
export function ClassPageSkeleton() {
  return (
    <PlaceChildPage back={{ href: "/classes", label: "" }} title={<PendingTitle />}>
      <Doors aria-hidden="true">
        {Array.from({ length: DOORS }, (_, index) => (
          <PictureCardSkeleton key={index} />
        ))}
      </Doors>
    </PlaceChildPage>
  );
}
