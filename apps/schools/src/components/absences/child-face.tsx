import { type WaitingAbsence } from "@zoonk/core/schools/absences/list-absences";
import { PersonFace } from "@zoonk/learn/_components/person-face";

/** A child in their circle, in the place of a page's or a card's picture. Their name is always beside it. */
export function ChildFace({
  absence: { name, personId },
  size,
}: {
  absence: Pick<WaitingAbsence, "name" | "personId">;
  size: string;
}) {
  return <PersonFace isNamed person={{ id: personId, name }} size={size} />;
}
