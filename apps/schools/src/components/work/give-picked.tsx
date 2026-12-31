import { getGivePath } from "@/lib/school-paths";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { GiveCover } from "./give-cover";
import { useGivenKindNames } from "./give-kinds";

/** The one thing they picked from a shelf, ready to give. */
export function GivePicked({
  what,
  ...shown
}: Omit<React.ComponentProps<typeof GiveCover>, "chip" | "isNamed">) {
  const names = useGivenKindNames();
  const { classId, classSubjectId, forIds } = shown;

  return (
    <PlaceChildPage
      back={{
        href: getGivePath({
          classId,
          make: what.kind,
          personIds: forIds,
          subjectId: classSubjectId,
        }),
        label: names[what.kind],
      }}
      title={what.title}
    >
      <GiveCover {...shown} isNamed what={what} />
    </PlaceChildPage>
  );
}
