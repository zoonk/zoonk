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

/** On Today: a child who can't get in, and the page that lets them. Nothing when everyone can. */
export async function LockedOut() {
  const [t, answer] = await Promise.all([getExtracted(), getLockedOut()]);

  if (answer.status !== "ready" || answer.data.length === 0) {
    return null;
  }

  return (
    <ListGroup>
      {answer.data.map(({ classId, className, enrollmentId, name }) => (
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
