import { getLockedOut } from "@zoonk/core/schools/keys/get-class-keys";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { CircleAlertIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

/** On Today: a child who can't get in, or a class somebody may be guessing at, and the page that settles it. */
export async function LockedOut() {
  const [t, answer] = await Promise.all([getExtracted(), getLockedOut()]);

  if (answer.status !== "ready") {
    return null;
  }

  const { guessedAt, students } = answer.data;

  if (guessedAt.length + students.length === 0) {
    return null;
  }

  return (
    <ListGroup>
      {guessedAt.map(({ classId, className }) => (
        <ListRowLink href={`/classes/${classId}/keys`} key={classId}>
          <ListRowIcon>
            <CircleAlertIcon aria-hidden="true" className="text-warning" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("Too many wrong tries to sign in today")}</ListRowTitle>
          </ListRowContent>
          <ListRowTrailing>{className}</ListRowTrailing>
        </ListRowLink>
      ))}
      {students.map(({ classId, className, enrollmentId, name }) => (
        <ListRowLink href={`/classes/${classId}/keys`} key={enrollmentId}>
          <ListRowIcon>
            <CircleAlertIcon aria-hidden="true" className="text-warning" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("{name} can’t sign in", { name })}</ListRowTitle>
          </ListRowContent>
          <ListRowTrailing>{className}</ListRowTrailing>
        </ListRowLink>
      ))}
    </ListGroup>
  );
}
