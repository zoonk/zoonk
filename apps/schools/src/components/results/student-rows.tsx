import { Face } from "@/components/class/face";
import { getStudentPath } from "@/lib/school-paths";
import {
  ListGroup,
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";

/** By class and by name, with no number beside anybody: it's whom to help, never who's worst. */
export function StudentRows({
  students,
}: {
  students: readonly { className: string; initials: string; name: string; personId: string }[];
}) {
  return (
    <ListGroup>
      {students.map(({ className, initials, name, personId }) => (
        <ListRowLink href={getStudentPath(personId)} key={personId}>
          <ListRowLeading>
            <Face initials={initials} />
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle>{name}</ListRowTitle>
          </ListRowContent>
          <ListRowTrailing className="font-mono text-xs">{className}</ListRowTrailing>
        </ListRowLink>
      ))}
    </ListGroup>
  );
}
