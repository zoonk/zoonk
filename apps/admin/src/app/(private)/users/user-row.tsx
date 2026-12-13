import { AdminTableCount } from "@/components/admin-table-columns";
import { AdminTableRow } from "@/components/admin-table-row";
import { AdminUserCell } from "@/components/admin-user-cell";
import { StateMark } from "@/components/state-mark";
import { type listUsers } from "@/data/users/list-users";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { capitalize, formatDate } from "@/lib/format";
import { TableCell } from "@zoonk/ui/components/table";

export async function UserRow({
  user,
}: {
  user: Awaited<ReturnType<typeof listUsers>>["users"][number];
}) {
  const timeZone = await getAdminTimeZone();

  return (
    <AdminTableRow>
      <AdminUserCell note={user.banned && "Banned"} user={user} userId={user.id} />

      <TableCell className={user.plan === "free" ? undefined : "text-foreground"}>
        {user.plan === "free" ? (
          capitalize(user.plan)
        ) : (
          <StateMark state="active">{capitalize(user.plan)}</StateMark>
        )}
      </TableCell>

      <AdminTableCount
        count={Number(user.progress?.totalBrainPower ?? 0)}
        many="Brain Power"
        one="Brain Power"
      />

      <TableCell className="text-muted-foreground">
        {user.progress ? formatDate(user.progress.lastActiveAt, { timeZone }) : "Never"}
      </TableCell>

      <TableCell className="text-muted-foreground">
        {formatDate(user.createdAt, { timeZone })}
      </TableCell>
    </AdminTableRow>
  );
}
