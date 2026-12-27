import { AdminTableRowLink } from "@/components/admin-table-row";
import { Link } from "@/components/link";
import { type NamedPerson, getPersonName } from "@/lib/learner-label";
import { TableCell } from "@zoonk/ui/components/table";

/**
 * A person in a table: their name over their email, opening their page. In a table about people
 * it is the row's link; where the row opens something else (`opensRow={false}`), only the cell's.
 */
export function AdminUserCell({
  note,
  opensRow = true,
  user,
  userId,
}: {
  /** A state staff must not miss, after the name: "Banned". */
  note?: string | null | false;
  opensRow?: boolean;
  user: NamedPerson | null | undefined;
  userId: string;
}) {
  const UserLink = opensRow ? AdminTableRowLink : Link;

  return (
    <TableCell>
      <UserLink className="block" href={`/users/${userId}`}>
        <span className="block truncate font-medium">
          {getPersonName(user)}
          {note ? (
            <span className="text-destructive-text text-xs font-normal"> · {note}</span>
          ) : null}
        </span>
        <span className="text-muted-foreground block truncate text-xs">
          {user && !user.isAnonymous ? user.email : "No email"}
        </span>
      </UserLink>
    </TableCell>
  );
}
