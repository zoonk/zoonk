import { AdminSection } from "@/components/admin-section";
import { listUserActivityKinds } from "@/data/users/get-user-learning-stats";
import { formatDuration } from "@/lib/format-duration";
import { getAdminLessonKindLabel } from "@/lib/lesson-label";
import { BarList } from "@zoonk/ui/components/bar-list";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";

/** Which activities they finish, most first, with the time each takes them. */
export async function UserActivityKinds({ userId }: { userId: string }) {
  "use cache: private";

  const kinds = await listUserActivityKinds(userId);

  if (kinds.length === 0) {
    return null;
  }

  return (
    <AdminSection title="Activities completed, by type">
      <BarList
        rows={kinds.map((row) => ({
          display: row.completedActivities.toLocaleString("en"),
          key: row.kind,
          name: getAdminLessonKindLabel(row.kind),
          note: [
            row.avgDurationSeconds === null
              ? null
              : `${formatDuration(row.avgDurationSeconds)} each`,
            `${formatDuration(row.totalDurationSeconds)} in all`,
          ]
            .filter(Boolean)
            .join(FACT_SEPARATOR),
          value: row.completedActivities,
        }))}
      />
    </AdminSection>
  );
}
