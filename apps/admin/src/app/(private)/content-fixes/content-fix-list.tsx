import { AdminNameCell } from "@/components/admin-name-cell";
import {
  type AdminTableColumn,
  AdminTableColumns,
  AdminTableColumnsSkeleton,
} from "@/components/admin-table-columns";
import { AdminTableRow } from "@/components/admin-table-row";
import { AdminTabs } from "@/components/admin-tabs";
import { type ContentFixListItem, listContentFixes } from "@/data/content-fixes/list-content-fixes";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDate } from "@/lib/format";
import { readQueryParam } from "@/lib/query-param";
import { TableCell } from "@zoonk/ui/components/table";
import { sharedPlace, sharedReason } from "./content-fix-batch";
import { ContentFixStatusMark, contentFixState } from "./content-fix-status";

type SearchParams = PageProps<"/content-fixes">["searchParams"];

const WAITING_COLUMNS: AdminTableColumn[] = [
  { label: "Fix", twoLines: true },
  { label: "Proposed by", phone: "hide", size: "wide" },
  { align: "right", label: "Proposed", phone: "fact" },
];

const DECIDED_COLUMNS: AdminTableColumn[] = [
  { label: "Fix", twoLines: true },
  { label: "Decision", phone: "fact", size: "wide" },
  { label: "Decided by", phone: "hide", size: "wide" },
  { align: "right", label: "Decided", phone: "fact" },
];

async function readView(searchParams: SearchParams): Promise<"decided" | "waiting"> {
  const params = await searchParams;
  return readQueryParam(params.view) === "decided" ? "decided" : "waiting";
}

/** The queue first, with how many wait; what was decided is the other view. */
export async function ContentFixViews({ searchParams }: { searchParams: SearchParams }) {
  const [view, { pending }] = await Promise.all([readView(searchParams), listContentFixes()]);

  return (
    <AdminTabs
      label="Fixes"
      options={[
        {
          count: pending.length,
          href: "/content-fixes",
          isActive: view === "waiting",
          label: "Waiting",
        },
        { href: "/content-fixes?view=decided", isActive: view === "decided", label: "Decided" },
      ]}
    />
  );
}

/** What the fix says is wrong, over where it is. */
function FixCell({ fix }: { fix: ContentFixListItem }) {
  return (
    <AdminNameCell
      href={`/content-fixes/${fix.id}`}
      note={fix.location.trail.join(" › ") || "Content that was deleted"}
      title={fix.revertsId ? `Undo: ${fix.reason}` : fix.reason}
    />
  );
}

/** Fixes proposed together are reviewed on one page, so the queue lists them once. */
function BatchCell({ fixes }: { fixes: readonly ContentFixListItem[] }) {
  const [first] = fixes;
  const reason = sharedReason(fixes) ?? "Each fix gives its own reason";
  const place = sharedPlace(fixes.map((fix) => fix.location.trail)).join(" › ");

  return (
    <AdminNameCell
      href={`/content-fixes/batches/${first?.batchId ?? ""}`}
      note={
        place
          ? `${String(fixes.length)} fixes · ${place}`
          : `${String(fixes.length)} fixes in ${String(new Set(fixes.map((fix) => fix.location.trail.join(" › "))).size)} places`
      }
      title={fixes.every((fix) => fix.revertsId) ? `Undo: ${reason}` : reason}
    />
  );
}

function groupByBatch(fixes: readonly ContentFixListItem[]): ContentFixListItem[][] {
  return [...Map.groupBy(fixes, (fix) => fix.batchId).values()];
}

export async function ContentFixList({ searchParams }: { searchParams: SearchParams }) {
  const timeZone = await getAdminTimeZone();

  const [view, { decided, pending }] = await Promise.all([
    readView(searchParams),
    listContentFixes(),
  ]);

  if (view === "decided") {
    return (
      <AdminTableColumns
        columns={DECIDED_COLUMNS}
        emptyLabel="No fix has been decided yet."
        isEmpty={decided.length === 0}
      >
        {decided.map((fix) => (
          <AdminTableRow key={fix.id}>
            <FixCell fix={fix} />
            <TableCell>
              <ContentFixStatusMark state={contentFixState(fix)} />
            </TableCell>
            <TableCell>{fix.decider?.name}</TableCell>
            <TableCell>{fix.decidedAt ? formatDate(fix.decidedAt, { timeZone }) : null}</TableCell>
          </AdminTableRow>
        ))}
      </AdminTableColumns>
    );
  }

  return (
    <AdminTableColumns
      columns={WAITING_COLUMNS}
      emptyLabel="No fix is waiting for review."
      isEmpty={pending.length === 0}
    >
      {groupByBatch(pending).map((fixes) => {
        const [first] = fixes;

        return first ? (
          <AdminTableRow key={first.id}>
            {fixes.length > 1 ? <BatchCell fixes={fixes} /> : <FixCell fix={first} />}
            <TableCell>{first.proposer?.name ?? "Deleted account"}</TableCell>
            <TableCell>{formatDate(first.createdAt, { timeZone })}</TableCell>
          </AdminTableRow>
        ) : null;
      })}
    </AdminTableColumns>
  );
}

export function ContentFixListSkeleton() {
  return <AdminTableColumnsSkeleton columns={WAITING_COLUMNS} />;
}
