import {
  type AdminTableColumn,
  AdminTableColumns,
  AdminTableColumnsSkeleton,
} from "@/components/admin-table-columns";
import { AdminTableRow } from "@/components/admin-table-row";
import { AdminUserCell } from "@/components/admin-user-cell";
import { AdminPagination } from "@/components/pagination";
import { type AdminSubscription, listSubscriptions } from "@/data/subscriptions/list-subscriptions";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDate } from "@/lib/format";
import { loadAdminPage } from "@/lib/load-admin-page";
import { parseSearchParams } from "@/lib/parse-search-params";
import {
  type SubscriptionFilter,
  getPlanLabel,
  getSubscriptionBilledBy,
  getSubscriptionStatusLabel,
  parseSubscriptionFilter,
  subscriptionFilterLabels,
} from "@/lib/subscription";
import { TableCell } from "@zoonk/ui/components/table";
import { cn } from "@zoonk/ui/lib/utils";

const COLUMNS: AdminTableColumn[] = [
  { label: "User", twoLines: true },
  { label: "Plan" },
  { label: "Billed by", size: "text" },
  { label: "State" },
  { align: "right", label: "Started" },
  { align: "right", label: "Renews or ends", size: "wide" },
];

/** States where money stopped or never arrived, which is what staff scan this list for. */
const TROUBLE = new Set(["canceled", "incomplete_expired", "past_due", "unpaid"]);

export async function SubscriptionList({
  searchParams,
}: {
  searchParams: PageProps<"/subscriptions">["searchParams"];
}) {
  const params = await searchParams;
  const { limit, page } = parseSearchParams(params);
  const filter = parseSubscriptionFilter(params.status);

  return <CachedSubscriptionList filter={filter} limit={limit} page={page} />;
}

async function CachedSubscriptionList({
  filter,
  limit,
  page,
}: {
  filter: SubscriptionFilter;
  limit: number;
  page: number;
}) {
  "use cache: private";

  const {
    subscriptions,
    page: shownPage,
    totalPages,
  } = await loadAdminPage({
    limit,
    load: ({ offset }) => listSubscriptions({ filter, limit, offset }),
    page,
  });

  return (
    <>
      <AdminTableColumns
        columns={COLUMNS}
        emptyLabel={
          filter === "all"
            ? "No subscriptions yet."
            : `No ${subscriptionFilterLabels[filter].toLowerCase()} subscriptions.`
        }
        isEmpty={subscriptions.length === 0}
      >
        {subscriptions.map((subscription) => (
          <SubscriptionRow key={subscription.id} subscription={subscription} />
        ))}
      </AdminTableColumns>

      <AdminPagination
        basePath="/subscriptions"
        limit={limit}
        page={shownPage}
        queryParams={{ status: filter === "all" ? undefined : filter }}
        totalPages={totalPages}
      />
    </>
  );
}

export function SubscriptionListSkeleton() {
  return <AdminTableColumnsSkeleton columns={COLUMNS} />;
}

async function SubscriptionRow({ subscription }: { subscription: AdminSubscription }) {
  const timeZone = await getAdminTimeZone();

  return (
    <AdminTableRow>
      <AdminUserCell user={subscription.user} userId={subscription.user.id} />

      <TableCell>{getPlanLabel(subscription.plan)}</TableCell>

      <TableCell>
        {getSubscriptionBilledBy(subscription)}
        {subscription.stripeSubscriptionId ? (
          <span className="text-muted-foreground block font-mono text-xs">
            {subscription.stripeSubscriptionId}
          </span>
        ) : null}
      </TableCell>

      <TableCell
        className={cn(
          subscription.status && TROUBLE.has(subscription.status) && "text-destructive-text",
        )}
      >
        {getSubscriptionStatusLabel(subscription.status)}
      </TableCell>

      <TableCell className="text-muted-foreground">
        {formatDate(subscription.periodStart, { timeZone })}
      </TableCell>
      <TableCell className="text-muted-foreground">
        {formatDate(subscription.periodEnd, { timeZone })}
      </TableCell>
    </AdminTableRow>
  );
}
