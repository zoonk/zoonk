import { AdminToolbar } from "@/components/admin-page";
import { AdminSectionEmpty } from "@/components/admin-section";
import { type AdminTableColumn, AdminTableColumns } from "@/components/admin-table-columns";
import { AdminTableRow, AdminTableRowLink } from "@/components/admin-table-row";
import { AdminTabs } from "@/components/admin-tabs";
import { StateMark } from "@/components/state-mark";
import {
  type GenerationFailure,
  LATEST_FAILURES_PER_WORKFLOW,
  getGenerationFailures,
} from "@/data/ai/get-generation-failures";
import { formatCount, formatDateTime } from "@/lib/format";
import { TableCell } from "@zoonk/ui/components/table";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { sumOf } from "@zoonk/utils/number";
import { generationWorkflowLabels, getGenerationFailureHref } from "./_utils/ai-labels";

const columns: AdminTableColumn[] = [
  { label: "What was being written" },
  { label: "Kind", phone: "hide", size: "wide" },
  { label: "State", phone: "fact", size: "wide" },
  { align: "right", label: "Updated", phone: "hide", size: "text" },
];

/** A buddy answer that failed has no text, so its row names the question it answers. */
function failureTitle(failure: GenerationFailure): string {
  if (failure.workflow === "lessonQuestion") {
    return `Answer to “${failure.label}”`;
  }

  return failure.label || "Untitled";
}

/** On a phone the Kind column folds under the name, so rows with one title still tell apart. */
function FailureLabel({ failure }: { failure: GenerationFailure }) {
  const href = getGenerationFailureHref(failure);
  const title = failureTitle(failure);

  return (
    <>
      <span className="line-clamp-2 whitespace-normal">
        {href ? (
          <AdminTableRowLink href={href} prefetch>
            {title}
          </AdminTableRowLink>
        ) : (
          title
        )}
      </span>
      <span className="text-muted-foreground block text-xs font-normal md:hidden">
        {generationWorkflowLabels[failure.workflow]}
      </span>
    </>
  );
}

function FailureState({ failure, now }: { failure: GenerationFailure; now: number }) {
  if (failure.status === "failed") {
    return <StateMark state="failed" />;
  }

  const days = Math.floor((now - failure.updatedAt.getTime()) / MS_PER_DAY);

  return (
    <StateMark state="stuck">
      {days > 0 ? `Stuck for ${formatCount(days, "day")}` : "Stuck today"}
    </StateMark>
  );
}

/**
 * What failed to be written, or started and never finished, newest first. A kind's view keeps its
 * count; a kind with nothing wrong has no view.
 */
export async function GenerationFailuresSection({ kind }: { kind: string | undefined }) {
  "use cache: private";

  const { counts, latest } = await getGenerationFailures();
  const kinds = counts.filter((row) => row.failed + row.stuck > 0);
  const current = kinds.find((row) => row.workflow === kind);
  const rows = current ? latest.filter((row) => row.workflow === current.workflow) : latest;
  const all = sumOf(kinds.map((row) => row.failed + row.stuck));
  const total = current ? current.failed + current.stuck : all;
  const now = Date.now();

  if (kinds.length === 0) {
    return <AdminSectionEmpty>Nothing failed and nothing is stuck.</AdminSectionEmpty>;
  }

  return (
    <>
      <AdminToolbar>
        <AdminTabs
          label="Kind"
          options={[
            { href: "/ai?tab=failed", isActive: !current, label: "All" },
            ...kinds.map((row) => ({
              count: row.failed + row.stuck,
              href: `/ai?tab=failed&kind=${row.workflow}`,
              isActive: row.workflow === current?.workflow,
              label: generationWorkflowLabels[row.workflow],
            })),
          ]}
        />
      </AdminToolbar>

      <div className="flex flex-col gap-3">
        <AdminTableColumns columns={columns} emptyLabel="" isEmpty={false}>
          {rows.map((failure) => (
            <AdminTableRow key={`${failure.workflow}|${failure.id}`}>
              <TableCell className="text-foreground font-medium">
                <FailureLabel failure={failure} />
              </TableCell>
              <TableCell>{generationWorkflowLabels[failure.workflow]}</TableCell>
              <TableCell>
                <FailureState failure={failure} now={now} />
              </TableCell>
              <TableCell>{formatDateTime(failure.updatedAt)}</TableCell>
            </AdminTableRow>
          ))}
        </AdminTableColumns>
        {rows.length < total ? (
          <p className="text-muted-foreground text-compact">
            The newest {LATEST_FAILURES_PER_WORKFLOW} of each kind, of {total.toLocaleString("en")}.
          </p>
        ) : null}
      </div>
    </>
  );
}
