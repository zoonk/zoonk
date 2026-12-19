import { AdminPagination } from "@/components/pagination";
import { listLearnerMilestoneUsers } from "@/data/stats/get-learner-milestones";
import { type LearnerMilestoneKind } from "@/lib/learner-milestone-filters";
import { loadAdminPage } from "@/lib/load-admin-page";
import { parseSearchParams } from "@/lib/parse-search-params";
import {
  LearnerMilestoneUsersTable,
  LearnerMilestoneUsersTableSkeleton,
} from "./learner-milestone-users-table";

export function LearnerMilestoneUsers({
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

  return (
    <CachedLearnerMilestoneUsers
      emptyMessage={emptyMessage}
      kind={kind}
      limit={limit}
      page={page}
      threshold={threshold}
    />
  );
}

/** Normalized values stay stable across both runtime-prefetch passes, unlike the raw search params. */
async function CachedLearnerMilestoneUsers({
  emptyMessage,
  kind,
  limit,
  page,
  threshold,
}: {
  emptyMessage: string;
  kind: LearnerMilestoneKind;
  limit: number;
  page: number;
  threshold: number;
}) {
  "use cache: private";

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
