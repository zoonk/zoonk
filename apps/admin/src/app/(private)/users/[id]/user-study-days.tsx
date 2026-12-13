import { AdminSection } from "@/components/admin-section";
import { type AdminTableColumn, AdminTableColumns } from "@/components/admin-table-columns";
import { AdminTableRow } from "@/components/admin-table-row";
import { type UserStudyDay, listUserStudyDays } from "@/data/users/list-user-study-days";
import { formatDay } from "@/lib/format";
import { TableCell } from "@zoonk/ui/components/table";

type ActivityKind = UserStudyDay["finished"][number];

/** What learners call each activity. */
const ACTIVITY_LABELS: Record<ActivityKind, string> = {
  checkpoint: "Test",
  learn: "Lesson",
  practice: "Practice",
  produce: "Writing or speaking",
  review: "Review",
};

/** "Review, Lesson ×5, Practice": each kind once, in the day's order. */
function describeActivities(finished: readonly ActivityKind[]): string {
  return [...Map.groupBy(finished, (kind) => kind)]
    .map(([kind, rows]) =>
      rows.length > 1 ? `${ACTIVITY_LABELS[kind]} ×${rows.length}` : ACTIVITY_LABELS[kind],
    )
    .join(", ");
}

function StudyDayRow({ day, showGoal }: { day: UserStudyDay; showGoal: boolean }) {
  return (
    <AdminTableRow>
      <TableCell className="text-foreground">{formatDay(day.date)}</TableCell>
      {showGoal ? <TableCell className="min-w-40">{day.goal?.title ?? "—"}</TableCell> : null}
      <TableCell className="whitespace-normal">{describeActivities(day.finished)}</TableCell>
      <TableCell numeric>{day.finished.length}</TableCell>
      <TableCell numeric>{day.brainPower.toLocaleString("en")}</TableCell>
    </AdminTableRow>
  );
}

/** The days of the Overview: enough to see whether they're studying this week. */
export const OVERVIEW_DAYS = 5;

/** Their last days of study, a row per goal studied on each. The Overview shows a few (`limit`). */
export async function UserStudyDays({ limit, userId }: { limit?: number; userId: string }) {
  "use cache: private";

  const all = await listUserStudyDays(userId);
  const days = limit ? all.slice(0, limit) : all;
  const showGoal = new Set(days.map((day) => day.goal?.id)).size > 1;

  const columns: AdminTableColumn[] = [
    { label: "Day" },
    ...(showGoal ? [{ label: "Goal" }] : []),
    { fill: true, label: "Finished" },
    { align: "right", label: "Activities" },
    { align: "right", label: "Brain Power" },
  ];

  return (
    <AdminSection title="Recent days">
      <AdminTableColumns
        columns={columns}
        emptyLabel="No study days yet."
        isEmpty={days.length === 0}
      >
        {days.map((day) => (
          <StudyDayRow day={day} key={day.id} showGoal={showGoal} />
        ))}
      </AdminTableColumns>
    </AdminSection>
  );
}
