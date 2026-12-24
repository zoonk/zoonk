import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { useExtracted } from "next-intl";
import { ListSkeleton } from "../student-app/list-skeleton";

/** A page about one class or one thing a class was given, while it's read. Its way back works at once. */
export function WaitingPage({ from }: { from: "classes" | "today" }) {
  const t = useExtracted();

  const label = {
    classes: t({ description: "The groups of students a school teaches.", message: "Classes" }),
    today: t("Today"),
  }[from];

  return (
    <PlaceChildPage back={{ href: `/${from}`, label }} title={<PendingTitle />}>
      <ListSkeleton />
    </PlaceChildPage>
  );
}
