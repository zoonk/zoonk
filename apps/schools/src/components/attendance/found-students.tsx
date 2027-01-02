import { type Roll } from "@zoonk/core/schools/attendance/see-roll";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useExtracted } from "next-intl";

/** Whoever isn't in the room and was looked for: found, and where. */
export function FoundStudents({ students }: { students: Roll["students"] }) {
  const t = useExtracted();

  return (
    students.length > 0 && (
      <ListGroup
        aria-label={t({
          description: "[status] A missing child was found somewhere at school.",
          id: "childWasFound",
          message: "Found",
        })}
      >
        {students.map(({ enrollmentId, found, name }) => (
          <ListRow className="items-center" key={enrollmentId}>
            <DoneMark className="size-5" />
            <ListRowContent>
              <ListRowTitle>{name.full}</ListRowTitle>
              <ListRowDescription>{found?.words}</ListRowDescription>
            </ListRowContent>
          </ListRow>
        ))}
      </ListGroup>
    )
  );
}
