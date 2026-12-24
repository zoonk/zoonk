import { AdminPagination } from "@/components/pagination";
import { listLearnerMilestoneUsers } from "@/data/stats/get-learner-milestones";
import { type LearnerMilestoneKind } from "@/lib/learner-milestone-filters";
import { loadAdminPage } from "@/lib/load-admin-page";
import { parseSearchParams } from "@/lib/parse-search-params";
import {
  LearnerMilestoneUsersTable,
  LearnerMilestoneUsersTableSkeleton,
} from "./learner-milestone-users-table";

export async function LearnerMilestoneUsers({
  emptyMessage,
  kind,
  params,
  threshold,
}: {
  emptyMessage: string;
  kind: LearnerMilestoneKind;
  params: Awaited<PageProps<"/stats/engagement/learners">["searchParams"]>;
  threshold: number;
}) {
  const { limit, page } = parseSearchParams(params);

  const {
    users,
    page: shownPage,
    totalPages,
  } = await loadAdminPage({
    limit,
    load: ({ offset }) => listLearnerMilestoneUsers(kind, threshold, limit, offset),
    page,
  });

  return (
    <>
      <LearnerMilestoneUsersTable emptyMessage={emptyMessage} users={users} />

      <AdminPagination
        basePath="/stats/engagement/learners"
        limit={limit}
        page={shownPage}
        queryParams={{ kind, threshold: threshold.toString() }}
        totalPages={totalPages}
      />
    </>
  );
}

export function LearnerMilestoneUsersSkeleton() {
  return <LearnerMilestoneUsersTableSkeleton />;
}
