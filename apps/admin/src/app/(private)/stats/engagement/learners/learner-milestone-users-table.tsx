import {
  type AdminTableColumn,
  AdminTableColumns,
  AdminTableColumnsSkeleton,
} from "@/components/admin-table-columns";
import { AdminTableRow } from "@/components/admin-table-row";
import { AdminUserCell } from "@/components/admin-user-cell";
import { type LearnerMilestoneUser } from "@/data/stats/get-learner-milestones";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDate, formatDay } from "@/lib/format";
import { TableCell } from "@zoonk/ui/components/table";

const COLUMNS: AdminTableColumn[] = [
  { label: "Learner", twoLines: true },
  { align: "right", label: "Lessons" },
  { align: "right", label: "Days" },
  { align: "right", label: "Brain Power" },
  { align: "right", label: "Last completed" },
  { align: "right", label: "Joined" },
];

export function LearnerMilestoneUsersTable({
  emptyMessage,
  users,
}: {
  emptyMessage: string;
  users: LearnerMilestoneUser[];
}) {
  return (
    <AdminTableColumns columns={COLUMNS} emptyLabel={emptyMessage} isEmpty={users.length === 0}>
      {users.map((user) => (
        <LearnerMilestoneUserRow key={user.id} user={user} />
      ))}
    </AdminTableColumns>
  );
}

export function LearnerMilestoneUsersTableSkeleton() {
  return <AdminTableColumnsSkeleton columns={COLUMNS} />;
}

async function LearnerMilestoneUserRow({ user }: { user: LearnerMilestoneUser }) {
  const timeZone = await getAdminTimeZone();

  return (
    <AdminTableRow>
      <AdminUserCell user={user} userId={user.id} />

      <TableCell numeric>{user.completedLessons.toLocaleString("en")}</TableCell>
      <TableCell numeric>{user.learningDays.toLocaleString("en")}</TableCell>
      <TableCell numeric>{user.totalBrainPower.toLocaleString("en")}</TableCell>
      <TableCell className="text-right">{formatLearnerDate(user.lastLearningDate)}</TableCell>
      <TableCell>{formatDate(user.createdAt, { timeZone })}</TableCell>
    </AdminTableRow>
  );
}

function formatLearnerDate(date: Date) {
  return formatDay(new Date(date));
}
