import {
  type AdminTableColumn,
  AdminTableColumns,
  AdminTableColumnsSkeleton,
} from "@/components/admin-table-columns";
import { AdminTabs } from "@/components/admin-tabs";
import { AdminPagination } from "@/components/pagination";
import { listFeedbackMessages } from "@/data/feedback/list-feedback-messages";
import { getInbox } from "@/data/inbox/get-inbox";
import { buildAdminHref } from "@/lib/admin-href";
import { loadAdminPage } from "@/lib/load-admin-page";
import { parseSearchParams } from "@/lib/parse-search-params";
import {
  FEEDBACK_FILTERS,
  type FeedbackFilter,
  parseFeedbackFilter,
  toFeedbackStatus,
} from "../_utils/feedback-filters";
import { feedbackStatusLabels } from "../_utils/feedback-labels";
import { MessageRow } from "./message-row";

const FILTER_LABELS: Record<FeedbackFilter, string> = { ...feedbackStatusLabels, all: "All" };

const EMPTY_LABELS: Record<FeedbackFilter, string> = {
  all: "No messages yet.",
  new: "No new messages.",
  read: "No read messages.",
  replied: "No replied messages.",
};

function messageColumns(filter: FeedbackFilter): AdminTableColumn[] {
  // State comes right after the first column, which gives it its room: the columns after it
  // stay where they are when the view changes.
  return [
    { label: "Message", twoLines: true },
    ...(filter === "all" ? [{ label: "State", phone: "fact" as const }] : []),
    { label: "About", phone: "hide", size: "text" },
    { align: "right", label: "Sent", phone: "fact" },
  ];
}

function filterHref(filter: FeedbackFilter) {
  return buildAdminHref({
    params: { status: filter === "new" ? undefined : filter },
    path: "/feedback/messages",
  });
}

export async function MessageFilter({
  searchParams,
}: {
  searchParams: PageProps<"/feedback/messages">["searchParams"];
}) {
  const [params, inbox] = await Promise.all([searchParams, getInbox()]);
  const current = parseFeedbackFilter(params);

  return (
    <AdminTabs
      label="Messages"
      options={FEEDBACK_FILTERS.map((filter) => ({
        count: filter === "new" ? inbox.feedback.count : undefined,
        href: filterHref(filter),
        isActive: filter === current,
        label: FILTER_LABELS[filter],
      }))}
    />
  );
}

export async function MessageList({
  searchParams,
}: {
  searchParams: PageProps<"/feedback/messages">["searchParams"];
}) {
  const params = await searchParams;
  const { limit, page } = parseSearchParams(params);
  const filter = parseFeedbackFilter(params);

  const {
    messages,
    page: shownPage,
    totalPages,
  } = await loadAdminPage({
    limit,
    load: ({ offset }) => listFeedbackMessages({ limit, offset, status: toFeedbackStatus(filter) }),
    page,
  });

  return (
    <>
      <AdminTableColumns
        columns={messageColumns(filter)}
        emptyLabel={EMPTY_LABELS[filter]}
        isEmpty={messages.length === 0}
      >
        {messages.map((message) => (
          <MessageRow key={message.id} message={message} showState={filter === "all"} />
        ))}
      </AdminTableColumns>

      <AdminPagination
        basePath="/feedback/messages"
        limit={limit}
        page={shownPage}
        queryParams={{ status: filter === "new" ? undefined : filter }}
        totalPages={totalPages}
      />
    </>
  );
}

export function MessageListSkeleton() {
  return <AdminTableColumnsSkeleton columns={messageColumns("new")} />;
}
