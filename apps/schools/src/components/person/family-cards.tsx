import { PersonFace } from "@zoonk/learn/_components/person-face";
import { Door, Doors } from "../look/doors";

/** Each adult of a student's family, once: their face, who they are to the student, and where they open. */
export function FamilyCards({
  adults,
}: {
  adults: readonly { href?: string; id: string; line: string; name: string }[];
}) {
  return (
    <Doors>
      {adults.map(({ href, id, line, name }) => (
        <Door
          art={<PersonFace isNamed person={{ id, name }} size="88cqw" />}
          key={id}
          open={href ? { href } : undefined}
          title={name}
        >
          {line}
        </Door>
      ))}
    </Doors>
  );
}
