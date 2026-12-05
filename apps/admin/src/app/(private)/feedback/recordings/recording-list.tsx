import {
  type AdminTableColumn,
  AdminTableColumns,
  AdminTableColumnsSkeleton,
} from "@/components/admin-table-columns";
import { AdminTabs } from "@/components/admin-tabs";
import { AdminPagination } from "@/components/pagination";
import { listDisputedRecordings } from "@/data/disputed-recordings/list-disputed-recordings";
import { getInbox } from "@/data/inbox/get-inbox";
import { buildAdminHref } from "@/lib/admin-href";
import { parseSearchParams } from "@/lib/parse-search-params";
import { getRequestInstant } from "@zoonk/core/learner/facts/request-instant";
import { RECORDING_VIEWS, type RecordingView, parseRecordingView } from "./_utils/recording-labels";
import { RecordingRow } from "./recording-row";

const VIEW_LABELS: Record<RecordingView, string> = { labeled: "Labeled", unlabeled: "To label" };

const EMPTY_LABELS: Record<RecordingView, string> = {
  labeled: "No labeled recordings.",
  unlabeled: "Nothing to label.",
};

function recordingColumns(view: RecordingView): AdminTableColumn[] {
  return [
    { label: "Sentence", twoLines: true },
    ...(view === "labeled"
      ? [{ label: "Label", phone: "fact" as const, size: "wide" as const }]
      : []),
    // On a phone, a label beside the dates cuts the sentence: there staff scan the label alone.
    { align: "right", label: "Disputed", phone: view === "labeled" ? "hide" : "fact" },
    { align: "right", label: "Deleted in", phone: view === "labeled" ? "hide" : "fact" },
  ];
}

function viewQuery(view: RecordingView) {
  return { view: view === "unlabeled" ? undefined : view };
}

export async function RecordingViews({
  searchParams,
}: {
  searchParams: PageProps<"/feedback/recordings">["searchParams"];
}) {
  const [params, inbox] = await Promise.all([searchParams, getInbox()]);
  const current = parseRecordingView(params);

  return (
    <AdminTabs
      label="Recordings"
      options={RECORDING_VIEWS.map((view) => ({
        count: view === "unlabeled" ? inbox.disputedRecordings.count : undefined,
        href: buildAdminHref({ params: viewQuery(view), path: "/feedback/recordings" }),
        isActive: view === current,
        label: VIEW_LABELS[view],
      }))}
    />
  );
}

export async function RecordingList({
  searchParams,
}: {
  searchParams: PageProps<"/feedback/recordings">["searchParams"];
}) {
  const params = await searchParams;
  const { page } = parseSearchParams(params);
  const view = parseRecordingView(params);

  const [{ pageSize, takes, total }, now] = await Promise.all([
    listDisputedRecordings(view, page),
    getRequestInstant(),
  ]);

  return (
    <>
      <AdminTableColumns
        columns={recordingColumns(view)}
        emptyLabel={EMPTY_LABELS[view]}
        isEmpty={takes.length === 0}
      >
        {takes.map((take) => (
          <RecordingRow key={take.id} now={now} showLabel={view === "labeled"} take={take} />
        ))}
      </AdminTableColumns>

      <AdminPagination
        basePath="/feedback/recordings"
        limit={pageSize}
        page={page}
        queryParams={viewQuery(view)}
        totalPages={Math.ceil(total / pageSize)}
      />
    </>
  );
}

export function RecordingListSkeleton() {
  return <AdminTableColumnsSkeleton columns={recordingColumns("unlabeled")} />;
}
