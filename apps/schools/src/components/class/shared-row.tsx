import { type NamedAssignment } from "@zoonk/core/schools/work/get-class-work";
import { ListRow, ListRowContent } from "@zoonk/learn/_components/list-group";
import { StudentFaces } from "./face";

/** Something several students share, such as a question they missed, with their faces. */
export function SharedRow({
  children,
  className,
  personIds,
  students,
}: {
  /** What it is, as the row's title. */
  children: React.ReactNode;
  className: string;
  personIds: readonly string[];
  students: NamedAssignment["students"];
}) {
  return (
    <ListRow className={className}>
      <ListRowContent>{children}</ListRowContent>
      <StudentFaces personIds={personIds} students={students} />
    </ListRow>
  );
}
