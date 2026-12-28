import { type NamedAssignment } from "@zoonk/core/schools/work/get-class-work";
import { ListRow, ListRowContent, ListRowDescription } from "@zoonk/learn/_components/list-group";
import { StudentNames } from "./student-names";

/** Something several students share, such as a question they missed, with who they are. */
export function SharedRow({
  children,
  personIds,
  students,
}: {
  /** What it is, as the row's title. */
  children: React.ReactNode;
  personIds: readonly string[];
  students: NamedAssignment["students"];
}) {
  return (
    <ListRow>
      <ListRowContent>
        {children}
        <ListRowDescription>
          <StudentNames
            students={students.filter(({ personId }) => personIds.includes(personId))}
          />
        </ListRowDescription>
      </ListRowContent>
    </ListRow>
  );
}
